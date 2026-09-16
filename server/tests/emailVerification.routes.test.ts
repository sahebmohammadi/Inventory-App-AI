import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User } from "../src/models/user.model.js";
import {
  VERIFICATION_TOKEN_TTL_MS,
  VerificationToken,
} from "../src/models/verificationToken.model.js";
import {
  setEmailDispatchBaseDelayMs,
  waitForEmailDispatches,
} from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { setTelegramSender } from "../src/services/telegram/telegramSender.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { CapturingTelegramSender } from "./helpers/capturingTelegramSender.js";
import { createTestBot, startUpdate } from "./helpers/telegramBot.js";

const app = createApp();
const PASSWORD = "SecurePass42";

let emailService: CapturingEmailService;
let telegramSender: CapturingTelegramSender;

beforeAll(async () => {
  await connectDb();
});

beforeEach(() => {
  emailService = new CapturingEmailService();
  setEmailService(emailService);
  setEmailDispatchBaseDelayMs(0);
  telegramSender = new CapturingTelegramSender();
  setTelegramSender(telegramSender);
});

afterEach(async () => {
  await waitForEmailDispatches();
  vi.useRealTimers();
  vi.restoreAllMocks();
  await Promise.all([
    User.deleteMany({}),
    RefreshToken.deleteMany({}),
    VerificationToken.deleteMany({}),
    AuthSession.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

function register(email: string, displayName = "Test User") {
  return request(app).post("/api/auth/register").send({ displayName, email, password: PASSWORD });
}

function tokenFrom(url: string): string {
  return new URL(url).searchParams.get("token")!;
}

function verify(token: string) {
  return request(app).post("/api/auth/email/verify").send({ token });
}

/** Registers a bootstrap admin, then a second Account whose verification link is returned. */
async function registerSecondAccount(email = "staff@example.com") {
  await register("admin@example.com");
  const res = await register(email, "Sam Staff");
  await waitForEmailDispatches();
  return { res, url: emailService.emailVerifications.at(-1)!.data.url };
}

async function createAdmin(overrides: Record<string, unknown>) {
  return User.create({
    displayName: "Admin",
    passwordHash: "not-a-real-hash",
    role: "ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    emailVerifiedAt: new Date(),
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: null,
    ...overrides,
  });
}

describe("POST /api/auth/register sends Email verification", () => {
  it("sends the first Account no email, and the second exactly one with a matching devMailUrl", async () => {
    const first = await register("admin@example.com");
    await waitForEmailDispatches();

    expect(first.status).toBe(201);
    expect(first.body.data.user.email).toBe("admin@example.com");
    expect(first.body.data.devMailUrl).toBeUndefined();
    expect(emailService.emailVerifications).toHaveLength(0);

    const second = await register("staff@example.com", "Sam Staff");
    await waitForEmailDispatches();

    expect(second.status).toBe(201);
    expect(second.body.data.user.email).toBe("staff@example.com");
    expect(emailService.emailVerifications).toHaveLength(1);
    const sent = emailService.emailVerifications[0]!;
    expect(sent.to).toBe("staff@example.com");
    expect(sent.data.displayName).toBe("Sam Staff");
    expect(sent.data.url.startsWith(`${env.APP_URL}/verify-email?token=`)).toBe(true);
    expect(second.body.data.devMailUrl).toBe(sent.data.url);
  });

  it("omits devMailUrl with the smtp driver or in production", async () => {
    await register("admin@example.com");

    const original = { MAIL_DRIVER: env.MAIL_DRIVER, NODE_ENV: env.NODE_ENV };
    let smtp: request.Response;
    let production: request.Response;
    try {
      env.MAIL_DRIVER = "smtp";
      smtp = await register("smtp@example.com");
      env.MAIL_DRIVER = original.MAIL_DRIVER;
      env.NODE_ENV = "production";
      production = await register("prod@example.com");
    } finally {
      Object.assign(env, original);
    }

    expect(smtp.body.data.devMailUrl).toBeUndefined();
    expect(production.body.data.devMailUrl).toBeUndefined();
    await waitForEmailDispatches();
    expect(emailService.emailVerifications).toHaveLength(2);
  });

  it("still registers when the mail provider keeps failing", async () => {
    await register("admin@example.com");
    emailService.failNextSends(3);

    const res = await register("staff@example.com");
    await waitForEmailDispatches();

    expect(res.status).toBe(201);
    const stored = await User.findOne({ email: "staff@example.com" });
    expect(stored!.lastEmailFailedType).toBe("EMAIL_VERIFY");
  });
});

describe("POST /api/auth/email/verify", () => {
  it("verifies with no session cookies, and never returns the user", async () => {
    const { url } = await registerSecondAccount();

    const res = await verify(tokenFrom(url));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { verified: true } });
    expect(res.headers["set-cookie"]).toBeUndefined();

    const stored = await User.findOne({ email: "staff@example.com" });
    expect(stored!.emailVerified).toBe(true);
    expect(stored!.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("works once: reusing the link returns TOKEN_INVALID", async () => {
    const { url } = await registerSecondAccount();

    expect((await verify(tokenFrom(url))).status).toBe(200);
    const reuse = await verify(tokenFrom(url));

    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe("TOKEN_INVALID");
  });

  it("returns TOKEN_EXPIRED after 24 hours, and leaves the Account unverified", async () => {
    const { url } = await registerSecondAccount();

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + VERIFICATION_TOKEN_TTL_MS.EMAIL_VERIFY + 1000);
    const res = await verify(tokenFrom(url));

    expect(res.body.error.code).toBe("TOKEN_EXPIRED");
    const stored = await User.findOne({ email: "staff@example.com" });
    expect(stored!.emailVerified).toBe(false);
  });

  it("returns TOKEN_INVALID for an unknown token", async () => {
    const res = await verify("not-a-real-token");

    expect(res.body.error.code).toBe("TOKEN_INVALID");
  });

  it("tells only ACTIVE ADMINs with a Linked Telegram that a PENDING Account is Approvable", async () => {
    await createAdmin({ email: "linked@example.com", telegramId: 111 });
    await createAdmin({ email: "unlinked@example.com" });
    await createAdmin({ email: "pending-admin@example.com", telegramId: 222, status: "PENDING" });
    await createAdmin({ email: "rejected-admin@example.com", telegramId: 333, status: "REJECTED" });
    await createAdmin({ email: "staff-linked@example.com", telegramId: 444, role: "STAFF" });
    await register("staff@example.com", "Sam Staff");
    await waitForEmailDispatches();

    await verify(tokenFrom(emailService.emailVerifications[0]!.data.url));

    expect(telegramSender.sent.map((m) => m.telegramId)).toEqual([111]);
    expect(telegramSender.sent[0]!.text).toContain("Sam Staff");
    expect(telegramSender.sent[0]!.text).toContain("staff@example.com");
  });

  it("sends no Approvable message when the Account isn't PENDING", async () => {
    await createAdmin({ email: "linked@example.com", telegramId: 111 });
    await register("staff@example.com");
    await waitForEmailDispatches();
    await User.updateOne({ email: "staff@example.com" }, { status: "REJECTED" });

    const res = await verify(tokenFrom(emailService.emailVerifications[0]!.data.url));

    expect(res.status).toBe(200);
    expect(telegramSender.sent).toHaveLength(0);
  });

  it("still verifies when the Telegram sender throws", async () => {
    await createAdmin({ email: "linked@example.com", telegramId: 111 });
    await register("staff@example.com");
    await waitForEmailDispatches();
    vi.spyOn(console, "error").mockImplementation(() => {});
    setTelegramSender({
      sendMessage: () => Promise.reject(new Error("Telegram is down")),
    });

    const res = await verify(tokenFrom(emailService.emailVerifications[0]!.data.url));

    expect(res.status).toBe(200);
    expect((await User.findOne({ email: "staff@example.com" }))!.emailVerified).toBe(true);
  });

  it("verifies a Telegram-created Account's link through the same endpoint", async () => {
    await register("admin@example.com");

    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = new URL(start.body.data.deepLink as string).searchParams.get("start")!;
    const { bot, sent } = createTestBot();
    await bot.handleUpdate(
      startUpdate({
        fromId: 777_000_111,
        username: "nadia_tg",
        firstName: "Nadia",
        payload: nonce,
      }),
    );
    const sessionId = start.body.data.sessionId as string;
    const code = sent[0]!.text.match(/\d{6}/)![0];
    await request(app).post("/api/auth/telegram/verify").send({ sessionId, code });
    await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "nadia@example.com" });
    await waitForEmailDispatches();

    const res = await verify(tokenFrom(emailService.emailVerifications[0]!.data.url));

    expect(res.status).toBe(200);
    expect((await User.findOne({ email: "nadia@example.com" }))!.emailVerified).toBe(true);
  });

  it("completes register → dev link → verified using only the API response", async () => {
    await register("admin@example.com");
    const res = await register("dev@example.com");

    const verified = await verify(tokenFrom(res.body.data.devMailUrl as string));

    expect(verified.status).toBe(200);
    expect((await User.findOne({ email: "dev@example.com" }))!.emailVerified).toBe(true);
  });
});
