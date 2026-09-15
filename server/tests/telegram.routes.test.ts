import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { User } from "../src/models/user.model.js";
import { setEmailService } from "../src/services/email/index.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { cookieHeader, parseCookies } from "./helpers.js";
import { createTestBot, startUpdate } from "./helpers/telegramBot.js";

const app = createApp();
const LINKED_TELEGRAM_ID = 555_000_111;
const UNKNOWN_TELEGRAM_ID = 555_000_222;

let emailService: CapturingEmailService;

beforeEach(() => {
  emailService = new CapturingEmailService();
  setEmailService(emailService);
});

function deepLinkNonce(deepLink: string): string {
  return new URL(deepLink).searchParams.get("start")!;
}

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await Promise.all([User.deleteMany({}), AuthSession.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function seedLinkedUser() {
  return User.create({
    displayName: "Theo Telegram",
    email: "theo@example.com",
    telegramId: LINKED_TELEGRAM_ID,
    telegramUsername: "theo_tg",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    emailVerifiedAt: new Date(),
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: null,
  });
}

async function runBotStart(nonce: string, overrides: Partial<Parameters<typeof startUpdate>[0]> = {}) {
  const { bot, sent } = createTestBot();
  await bot.handleUpdate(
    startUpdate({ fromId: LINKED_TELEGRAM_ID, username: "theo_tg", firstName: "Theo", payload: nonce, ...overrides }),
  );
  return sent;
}

/** Drives a fresh Auth session through start -> bot /start -> verify for an unrecognised Telegram id. */
async function startVerifyToProfile(
  overrides: Partial<Parameters<typeof startUpdate>[0]> = {},
): Promise<string> {
  const start = await request(app).post("/api/auth/telegram/session").send();
  const nonce = deepLinkNonce(start.body.data.deepLink);
  const sent = await runBotStart(nonce, {
    fromId: UNKNOWN_TELEGRAM_ID,
    username: "nadia_tg",
    firstName: "Nadia",
    lastName: "New",
    ...overrides,
  });
  const code = sent[0]!.text.match(/\d{6}/)![0];
  const sessionId = start.body.data.sessionId as string;
  await request(app).post("/api/auth/telegram/verify").send({ sessionId, code });
  return sessionId;
}

describe("POST /api/auth/telegram/session", () => {
  it("returns an opaque session id, a bot deep link carrying a nonce, and a 5-minute expiry", async () => {
    const res = await request(app).post("/api/auth/telegram/session").send();

    expect(res.status).toBe(200);
    expect(res.body.data.sessionId).toEqual(expect.any(String));
    expect(res.body.data.deepLink).toMatch(/^https:\/\/t\.me\/.+\?start=.+/);
    expect(new Date(res.body.data.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const stored = await AuthSession.findOne({});
    expect(stored).not.toBeNull();
    expect(stored!.sessionIdHash).not.toBe(res.body.data.sessionId);
    expect(stored!.nonceHash).not.toBe(deepLinkNonce(res.body.data.deepLink));
    expect(stored!.status).toBe("AWAITING_START");
  });
});

describe("GET /api/auth/telegram/session/:id", () => {
  it("reflects AWAITING_START right after creation", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const poll = await request(app).get(`/api/auth/telegram/session/${start.body.data.sessionId}`);

    expect(poll.status).toBe(200);
    expect(poll.body.data.status).toBe("AWAITING_START");
    expect(poll.body.data.attemptsLeft).toBe(3);
  });

  it("moves to AWAITING_OTP once the bot receives /start <nonce>", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);

    await runBotStart(nonce);

    const poll = await request(app).get(`/api/auth/telegram/session/${start.body.data.sessionId}`);
    expect(poll.body.data.status).toBe("AWAITING_OTP");
  });

  it("returns SESSION_EXPIRED for an unknown session id", async () => {
    const res = await request(app).get("/api/auth/telegram/session/not-a-real-id");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
  });
});

describe("bot /start <nonce>", () => {
  it("captures the Telegram id/username/name and sends a 6-digit code, never revealing it in the reply text alone", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);

    const sent = await runBotStart(nonce, { lastName: "Example" });

    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toMatch(/\d{6}/);
    expect(sent[0]!.text.toLowerCase()).toContain("never share");

    const session = await AuthSession.findOne({});
    expect(session!.telegramId).toBe(LINKED_TELEGRAM_ID);
    expect(session!.telegramUsername).toBe("theo_tg");
    expect(session!.status).toBe("AWAITING_OTP");
  });

  it("gives one generic reply and changes nothing for a reused, unknown, or expired nonce", async () => {
    const sentUnknown = await runBotStart("this-nonce-does-not-exist");
    expect(sentUnknown).toHaveLength(1);
    expect(sentUnknown[0]!.text.toLowerCase()).toContain("expired or was already used");

    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);
    await runBotStart(nonce);

    // Reusing the same nonce a second time (already AWAITING_OTP, no longer AWAITING_START).
    const sentReused = await runBotStart(nonce);
    expect(sentReused[0]!.text.toLowerCase()).toContain("expired or was already used");

    expect(await AuthSession.countDocuments({})).toBe(1);
  });

  it("invalidates a Telegram id's other live LOGIN Auth session when a new one binds it", async () => {
    const first = await request(app).post("/api/auth/telegram/session").send();
    await runBotStart(deepLinkNonce(first.body.data.deepLink));

    const second = await request(app).post("/api/auth/telegram/session").send();
    await runBotStart(deepLinkNonce(second.body.data.deepLink));

    expect(await AuthSession.countDocuments({})).toBe(1);
    const firstPoll = await request(app).get(`/api/auth/telegram/session/${first.body.data.sessionId}`);
    expect(firstPoll.status).toBe(401);
    expect(firstPoll.body.error.code).toBe("SESSION_EXPIRED");
  });
});

describe("POST /api/auth/telegram/verify", () => {
  async function startAndSendCode() {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);
    const sent = await runBotStart(nonce);
    const code = sent[0]!.text.match(/\d{6}/)![0];
    return { sessionId: start.body.data.sessionId as string, code };
  }

  it("signs in a known Telegram id: CONSUMED with the Account, and sets Device session cookies", async () => {
    await seedLinkedUser();
    const { sessionId, code } = await startAndSendCode();

    const res = await request(app).post("/api/auth/telegram/verify").send({ sessionId, code });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CONSUMED");
    expect(res.body.data.user.email).toBe("theo@example.com");

    const cookies = parseCookies(res.headers["set-cookie"] as unknown as string[]);
    expect(cookies.access_token).toBeTruthy();
    expect(cookies.refresh_token).toBeTruthy();

    const meRes = await request(app).get("/api/auth/me").set("Cookie", cookieHeader(cookies));
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe("theo@example.com");

    expect((await AuthSession.findOne({}))!.status).toBe("CONSUMED");
  });

  it("rejects a wrong code with OTP_INVALID and sets no cookies", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    const res = await request(app).post("/api/auth/telegram/verify").send({ sessionId, code: "000000" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("OTP_INVALID");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("destroys the Auth session on the third wrong code", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post("/api/auth/telegram/verify")
        .send({ sessionId, code: "000000" });
      expect(res.body.error.code).toBe("OTP_INVALID");
    }

    expect(await AuthSession.countDocuments({})).toBe(0);
    const poll = await request(app).get(`/api/auth/telegram/session/${sessionId}`);
    expect(poll.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("returns OTP_INVALID when verifying before /start", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();

    const res = await request(app)
      .post("/api/auth/telegram/verify")
      .send({ sessionId: start.body.data.sessionId, code: "123456" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("OTP_INVALID");
  });

  it("returns SESSION_EXPIRED for an unknown session id", async () => {
    const res = await request(app)
      .post("/api/auth/telegram/verify")
      .send({ sessionId: "not-a-real-id", code: "123456" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("moves an unrecognised Telegram id to AWAITING_PROFILE with a prefill name, no cookies, and a 10-minute expiry", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);
    const sent = await runBotStart(nonce, {
      fromId: UNKNOWN_TELEGRAM_ID,
      username: "nadia_tg",
      firstName: "Nadia",
      lastName: "New",
    });
    const code = sent[0]!.text.match(/\d{6}/)![0];
    const sessionId = start.body.data.sessionId as string;

    const res = await request(app).post("/api/auth/telegram/verify").send({ sessionId, code });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("AWAITING_PROFILE");
    expect(res.body.data.prefill.displayName).toBe("Nadia New");
    expect(res.headers["set-cookie"]).toBeUndefined();

    const session = await AuthSession.findOne({});
    expect(session!.status).toBe("AWAITING_PROFILE");
    const minutesLeft = (session!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutesLeft).toBeGreaterThan(9);
    expect(minutesLeft).toBeLessThanOrEqual(10);
  });
});

describe("POST /api/auth/telegram/complete", () => {
  it("creates exactly one STAFF + PENDING + unverified Account with Telegram set, signs in, and sends Email verification", async () => {
    await seedLinkedUser();
    const sessionId = await startVerifyToProfile();

    const res = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "nadia@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CONSUMED");
    expect(res.body.data.user.email).toBe("nadia@example.com");
    expect(res.body.data.user.role).toBe("STAFF");
    expect(res.body.data.user.status).toBe("PENDING");
    expect(res.body.data.user.emailVerified).toBe(false);
    expect(res.body.data.user.telegramUsername).toBe("nadia_tg");

    const cookies = parseCookies(res.headers["set-cookie"] as unknown as string[]);
    expect(cookies.access_token).toBeTruthy();
    expect(cookies.refresh_token).toBeTruthy();

    expect(await User.countDocuments({ email: "nadia@example.com" })).toBe(1);
    const created = await User.findOne({ email: "nadia@example.com" });
    expect(created!.telegramId).toBe(UNKNOWN_TELEGRAM_ID);

    expect(emailService.emailVerifications).toHaveLength(1);
    expect(emailService.emailVerifications[0]!.to).toBe("nadia@example.com");
    expect(emailService.emailVerifications[0]!.data.url.startsWith(env.CLIENT_ORIGIN)).toBe(true);
  });

  it("bootstraps the first account ever through Telegram as ADMIN + ACTIVE + verified, with no email sent", async () => {
    const sessionId = await startVerifyToProfile();

    const res = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "First Person", email: "first@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("ADMIN");
    expect(res.body.data.user.status).toBe("ACTIVE");
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(emailService.emailVerifications).toHaveLength(0);
  });

  it("rejects complete outside AWAITING_PROFILE with SESSION_EXPIRED", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();

    const res = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId: start.body.data.sessionId, displayName: "X Y", email: "xy@example.com" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("rate-limits complete after 5 attempts on the same Auth session", async () => {
    await seedLinkedUser();
    const sessionId = await startVerifyToProfile();

    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post("/api/auth/telegram/complete")
        .send({ sessionId, displayName: "Nadia New", email: "theo@example.com" });
      expect(res.body.error.code).toBe("DUPLICATE_EMAIL");
    }

    const sixth = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "theo@example.com" });

    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("RATE_LIMITED");
  });
});
