import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User } from "../src/models/user.model.js";
import { VerificationToken } from "../src/models/verificationToken.model.js";
import {
  setEmailDispatchBaseDelayMs,
  waitForEmailDispatches,
} from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { cookieHeader, parseCookies } from "./helpers.js";

const app = createApp();
const PASSWORD = "SecurePass42";
const ONE_HOUR_MS = 60 * 60 * 1000;

let emailService: CapturingEmailService;

beforeAll(async () => {
  await connectDb();
});

beforeEach(() => {
  emailService = new CapturingEmailService();
  setEmailService(emailService);
  setEmailDispatchBaseDelayMs(0);
});

afterEach(async () => {
  await waitForEmailDispatches();
  vi.useRealTimers();
  await Promise.all([
    User.deleteMany({}),
    RefreshToken.deleteMany({}),
    VerificationToken.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

type Session = Record<string, string>;

async function register(email: string, displayName = "Test User"): Promise<Session> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ displayName, email, password: PASSWORD });
  await waitForEmailDispatches();
  return parseCookies(res.headers["set-cookie"] as unknown as string[]);
}

/** Registers a bootstrap admin, then a second, unverified Account whose session is returned. */
async function signedInUnverifiedAccount(email = "staff@example.com"): Promise<Session> {
  await register("admin@example.com", "Admin");
  return register(email, "Sam Staff");
}

function resend(session: Session) {
  return request(app)
    .post("/api/auth/email/verify/resend")
    .set("Cookie", cookieHeader(session))
    .set("X-CSRF-Token", session.csrf_token!)
    .send();
}

function changeEmail(session: Session, email: string) {
  return request(app)
    .patch("/api/auth/email")
    .set("Cookie", cookieHeader(session))
    .set("X-CSRF-Token", session.csrf_token!)
    .send({ email });
}

function verify(url: string) {
  const token = new URL(url).searchParams.get("token")!;
  return request(app).post("/api/auth/email/verify").send({ token });
}

function lastVerificationUrl(): string {
  return emailService.emailVerifications.at(-1)!.data.url;
}

describe("POST /api/auth/email/verify/resend", () => {
  it("sends a new link that verifies, and the previous link stops working", async () => {
    const session = await signedInUnverifiedAccount();
    const oldUrl = lastVerificationUrl();

    const res = await resend(session);
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(emailService.emailVerifications).toHaveLength(2);
    const sent = emailService.emailVerifications[1]!;
    expect(sent.to).toBe("staff@example.com");
    expect(res.body.data).toEqual({ devMailUrl: sent.data.url });

    const old = await verify(oldUrl);
    expect(old.body.error.code).toBe("TOKEN_INVALID");
    expect((await verify(sent.data.url)).status).toBe(200);
  });

  it("returns the generic response and sends nothing for an already-verified Account", async () => {
    const adminSession = await register("admin@example.com", "Admin");

    const res = await resend(adminSession);
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: {} });
    expect(emailService.emailVerifications).toHaveLength(0);
  });

  it("requires a session and a CSRF token", async () => {
    const session = await signedInUnverifiedAccount();

    const noSession = await request(app).post("/api/auth/email/verify/resend").send();
    expect(noSession.status).toBe(401);

    const noCsrf = await request(app)
      .post("/api/auth/email/verify/resend")
      .set("Cookie", cookieHeader(session))
      .send();
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("CSRF_FAILED");
  });
});

describe("PATCH /api/auth/email", () => {
  it("updates the email, sends a working link to the new address, and kills the old link", async () => {
    const session = await signedInUnverifiedAccount("typo@example.con");
    const oldUrl = lastVerificationUrl();

    const res = await changeEmail(session, "  Fixed@Example.com ");
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("fixed@example.com");
    expect(res.body.data.user.emailVerified).toBe(false);
    const sent = emailService.emailVerifications.at(-1)!;
    expect(sent.to).toBe("fixed@example.com");
    expect(res.body.data.devMailUrl).toBe(sent.data.url);

    expect((await verify(oldUrl)).body.error.code).toBe("TOKEN_INVALID");
    expect((await verify(sent.data.url)).status).toBe(200);
    const stored = await User.findOne({ email: "fixed@example.com" });
    expect(stored!.emailVerified).toBe(true);
    expect(await User.findOne({ email: "typo@example.con" })).toBeNull();
  });

  it("behaves as resend when the address is unchanged", async () => {
    const session = await signedInUnverifiedAccount();
    const oldUrl = lastVerificationUrl();

    const res = await changeEmail(session, "staff@example.com");
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("staff@example.com");
    expect(emailService.emailVerifications).toHaveLength(2);
    expect((await verify(oldUrl)).body.error.code).toBe("TOKEN_INVALID");
    expect((await verify(lastVerificationUrl())).status).toBe(200);
  });

  it("returns 403 FORBIDDEN for a verified Account and changes nothing", async () => {
    const adminSession = await register("admin@example.com", "Admin");

    const res = await changeEmail(adminSession, "new-admin@example.com");
    await waitForEmailDispatches();

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect(await User.findOne({ email: "admin@example.com" })).not.toBeNull();
    expect(emailService.emailVerifications).toHaveLength(0);
  });

  it("returns 409 DUPLICATE_EMAIL when the address belongs to another Account", async () => {
    const session = await signedInUnverifiedAccount();

    const res = await changeEmail(session, "admin@example.com");
    await waitForEmailDispatches();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_EMAIL");
    expect(await User.findOne({ email: "staff@example.com" })).not.toBeNull();
    expect(emailService.emailVerifications).toHaveLength(1);
  });

  it("rejects an invalid address with a validation error", async () => {
    const session = await signedInUnverifiedAccount();

    const res = await changeEmail(session, "not-an-email");

    expect(res.status).toBe(400);
  });

  it("requires a session and a CSRF token", async () => {
    const session = await signedInUnverifiedAccount();

    const noSession = await request(app).patch("/api/auth/email").send({ email: "x@example.com" });
    expect(noSession.status).toBe(401);

    const noCsrf = await request(app)
      .patch("/api/auth/email")
      .set("Cookie", cookieHeader(session))
      .send({ email: "x@example.com" });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("CSRF_FAILED");
  });
});

describe("the shared resend / change-email limit", () => {
  it("returns 429 with retryAfter and Retry-After on the 4th combined call within an hour", async () => {
    const session = await signedInUnverifiedAccount();

    expect((await resend(session)).status).toBe(200);
    expect((await changeEmail(session, "second@example.com")).status).toBe(200);
    expect((await resend(session)).status).toBe(200);
    const over = await changeEmail(session, "third@example.com");

    expect(over.status).toBe(429);
    expect(over.body.error.code).toBe("RATE_LIMITED");
    const retryAfter = over.body.error.details.retryAfter as number;
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(ONE_HOUR_MS / 1000);
    expect(over.headers["retry-after"]).toBe(String(retryAfter));
  });

  it("counts per Account, and opens again after the hour", async () => {
    const session = await signedInUnverifiedAccount();
    const other = await register("other@example.com", "Olive Other");
    for (let i = 0; i < 3; i++) await resend(session);

    expect((await resend(session)).status).toBe(429);
    expect((await resend(other)).status).toBe(200);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + ONE_HOUR_MS + 1000);
    // The access token has expired by now too, so sign in afresh.
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "staff@example.com", password: PASSWORD });
    const fresh = parseCookies(login.headers["set-cookie"] as unknown as string[]);

    expect((await resend(fresh)).status).toBe(200);
  });
});
