import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { LoginAttempt } from "../src/models/loginAttempt.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User } from "../src/models/user.model.js";
import { VerificationToken } from "../src/models/verificationToken.model.js";
import { setEmailDispatchBaseDelayMs, waitForEmailDispatches } from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";

const app = createApp();
const PASSWORD = "SecurePass42";

type Send = () => request.Test;

/** Sends `allowed` requests that must not be limited, then returns the first one over the limit. */
async function exhaust(send: Send, allowed: number): Promise<request.Response> {
  for (let i = 0; i < allowed; i++) {
    const res = await send();
    expect(res.status).not.toBe(429);
  }
  return send();
}

function expectRateLimited(res: request.Response, windowSeconds: number): void {
  expect(res.status).toBe(429);
  expect(res.body.error.code).toBe("RATE_LIMITED");
  const retryAfter = res.body.error.details.retryAfter as number;
  expect(retryAfter).toBeGreaterThan(0);
  expect(retryAfter).toBeLessThanOrEqual(windowSeconds);
  expect(res.headers["retry-after"]).toBe(String(retryAfter));
}

beforeAll(async () => {
  await connectDb();
});

beforeEach(() => {
  setEmailService(new CapturingEmailService());
  setEmailDispatchBaseDelayMs(0);
});

afterEach(async () => {
  await waitForEmailDispatches();
  await Promise.all([
    User.deleteMany({}),
    RefreshToken.deleteMany({}),
    LoginAttempt.deleteMany({}),
    VerificationToken.deleteMany({}),
    AuthSession.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("per-IP abuse limits", () => {
  it("limits sign-in to 10 per IP per 15 minutes, across different emails", async () => {
    let attempt = 0;
    const res = await exhaust(
      () =>
        request(app)
          .post("/api/auth/login")
          .send({ email: `nobody${attempt++}@example.com`, password: "wrong-pass-1" }),
      10,
    );

    expectRateLimited(res, 15 * 60);
  });

  it("limits registration to 5 per IP per hour", async () => {
    let attempt = 0;
    const res = await exhaust(
      () =>
        request(app)
          .post("/api/auth/register")
          .send({ displayName: "Test User", email: `person${attempt++}@example.com`, password: PASSWORD }),
      5,
    );

    expectRateLimited(res, 60 * 60);
    expect(await User.countDocuments({})).toBe(5);
  });

  it("limits starting a Telegram Auth session to 10 per IP per 15 minutes", async () => {
    const res = await exhaust(() => request(app).post("/api/auth/telegram/session").send(), 10);

    expectRateLimited(res, 15 * 60);
    expect(await AuthSession.countDocuments({})).toBe(10);
  });

  it("limits verifying a Telegram code to 10 per IP per 15 minutes", async () => {
    const res = await exhaust(
      () =>
        request(app)
          .post("/api/auth/telegram/verify")
          .send({ sessionId: "unknown-session", code: "123456" }),
      10,
    );

    expectRateLimited(res, 15 * 60);
  });
});

describe("Account lockout alongside the per-IP sign-in limit", () => {
  it("still locks an Account with 423 on the 5th wrong password, with a Retry-After header", async () => {
    const email = "lockout@example.com";
    await request(app).post("/api/auth/register").send({ displayName: "Test User", email, password: PASSWORD });

    const locked = await exhaust(
      () => request(app).post("/api/auth/login").send({ email, password: "wrong-pass-1" }),
      4,
    );

    expect(locked.status).toBe(423);
    expect(locked.body.error.code).toBe("ACCOUNT_LOCKED");
    expect(locked.headers["retry-after"]).toBe(String(locked.body.error.details.retryAfter));
  });
});
