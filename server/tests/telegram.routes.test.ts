import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { User } from "../src/models/user.model.js";
import { setEmailDispatchBaseDelayMs, waitForEmailDispatches } from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { setTelegramSender } from "../src/services/telegram/telegramSender.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { CapturingTelegramSender } from "./helpers/capturingTelegramSender.js";
import { cookieHeader, parseCookies } from "./helpers.js";
import { cancelUpdate, createTestBot, startUpdate } from "./helpers/telegramBot.js";

const app = createApp();
const LINKED_TELEGRAM_ID = 555_000_111;
const UNKNOWN_TELEGRAM_ID = 555_000_222;

let emailService: CapturingEmailService;
let telegramSender: CapturingTelegramSender;

beforeEach(() => {
  emailService = new CapturingEmailService();
  setEmailService(emailService);
  setEmailDispatchBaseDelayMs(0);
  telegramSender = new CapturingTelegramSender();
  setTelegramSender(telegramSender);
});

function deepLinkNonce(deepLink: string): string {
  return new URL(deepLink).searchParams.get("start")!;
}

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await waitForEmailDispatches();
  vi.useRealTimers();
  await Promise.all([User.deleteMany({}), AuthSession.deleteMany({}), RateLimitHit.deleteMany({})]);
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

/** Starts a fresh Auth session and drives it to AWAITING_OTP for a known Telegram id. */
async function startAndSendCode(): Promise<{ sessionId: string; code: string }> {
  const start = await request(app).post("/api/auth/telegram/session").send();
  const nonce = deepLinkNonce(start.body.data.deepLink);
  const sent = await runBotStart(nonce);
  const code = sent[0]!.text.match(/\d{6}/)![0];
  return { sessionId: start.body.data.sessionId as string, code };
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

  it("reports resends left and when resend becomes available once AWAITING_OTP, surviving a fresh poll like a reload would", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);
    const sentAt = Date.now();

    await runBotStart(nonce);

    const poll = await request(app).get(`/api/auth/telegram/session/${start.body.data.sessionId}`);
    expect(poll.body.data.resendsLeft).toBe(3);
    const availableAt = new Date(poll.body.data.resendAvailableAt).getTime();
    expect(availableAt).toBeGreaterThanOrEqual(sentAt + 59_000);
    expect(availableAt).toBeLessThanOrEqual(sentAt + 61_000);

    // A second poll (standing in for a page reload) reads the same server-derived value.
    const reloadPoll = await request(app).get(`/api/auth/telegram/session/${start.body.data.sessionId}`);
    expect(reloadPoll.body.data.resendAvailableAt).toBe(poll.body.data.resendAvailableAt);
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

describe("bot bare /start", () => {
  it("replies with sign-in instructions and changes no Auth session", async () => {
    const { bot, sent } = createTestBot();
    await bot.handleUpdate(startUpdate({ fromId: LINKED_TELEGRAM_ID, username: "theo_tg" }));

    expect(sent).toHaveLength(1);
    expect(sent[0]!.text.toLowerCase()).toContain("sign in with telegram");
    expect(await AuthSession.countDocuments({})).toBe(0);
  });
});

describe("bot /cancel", () => {
  it("deletes the live Auth session bound to the Telegram id, confirms in chat, and expires the next poll", async () => {
    const start = await request(app).post("/api/auth/telegram/session").send();
    await runBotStart(deepLinkNonce(start.body.data.deepLink));
    expect(await AuthSession.countDocuments({})).toBe(1);

    const { bot, sent } = createTestBot();
    await bot.handleUpdate(cancelUpdate({ fromId: LINKED_TELEGRAM_ID, username: "theo_tg" }));

    expect(sent).toHaveLength(1);
    expect(sent[0]!.text.toLowerCase()).toContain("cancelled");
    expect(await AuthSession.countDocuments({})).toBe(0);

    const poll = await request(app).get(`/api/auth/telegram/session/${start.body.data.sessionId}`);
    expect(poll.status).toBe(401);
    expect(poll.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("replies harmlessly when there is nothing live to cancel", async () => {
    const { bot, sent } = createTestBot();
    await bot.handleUpdate(cancelUpdate({ fromId: UNKNOWN_TELEGRAM_ID }));

    expect(sent).toHaveLength(1);
    expect(sent[0]!.text.toLowerCase()).toContain("nothing to cancel");
    expect(await AuthSession.countDocuments({})).toBe(0);
  });
});

describe("POST /api/auth/telegram/verify", () => {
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

  it("rejects a wrong code with OTP_INVALID, sets no cookies, and reports attempts left", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    const res = await request(app).post("/api/auth/telegram/verify").send({ sessionId, code: "000000" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("OTP_INVALID");
    expect(res.body.error.details.attemptsLeft).toBe(2);
    expect(res.headers["set-cookie"]).toBeUndefined();

    const poll = await request(app).get(`/api/auth/telegram/session/${sessionId}`);
    expect(poll.body.data.attemptsLeft).toBe(2);
  });

  it("destroys the Auth session on the third wrong code, reporting zero attempts left, then SESSION_EXPIRED afterwards", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post("/api/auth/telegram/verify")
        .send({ sessionId, code: "000000" });
      expect(res.body.error.code).toBe("OTP_INVALID");
      expect(res.body.error.details.attemptsLeft).toBe(2 - i);
    }

    expect(await AuthSession.countDocuments({})).toBe(0);
    const poll = await request(app).get(`/api/auth/telegram/session/${sessionId}`);
    expect(poll.body.error.code).toBe("SESSION_EXPIRED");

    const again = await request(app)
      .post("/api/auth/telegram/verify")
      .send({ sessionId, code: "111111" });
    expect(again.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("returns OTP_EXPIRED without using an attempt once the 2-minute window has passed", async () => {
    await seedLinkedUser();
    const { sessionId, code } = await startAndSendCode();

    vi.setSystemTime(Date.now() + 2 * 60 * 1000 + 1000);

    const res = await request(app).post("/api/auth/telegram/verify").send({ sessionId, code });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("OTP_EXPIRED");

    const poll = await request(app).get(`/api/auth/telegram/session/${sessionId}`);
    expect(poll.body.data.attemptsLeft).toBe(3);
  });

  it("never lets concurrent wrong codes double-count the same attempt (no lost updates)", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    // Five wrong guesses race at once — the session must still die by attempt 3, and a request
    // that loses the race to the destroy sees SESSION_EXPIRED rather than a stale count.
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post("/api/auth/telegram/verify").send({ sessionId, code: "000111" }),
      ),
    );

    for (const res of results) {
      expect(["OTP_INVALID", "SESSION_EXPIRED"]).toContain(res.body.error.code);
    }

    const nonZeroAttemptsLeft = results
      .filter((res) => res.body.error.code === "OTP_INVALID")
      .map((res) => res.body.error.details.attemptsLeft as number)
      .filter((n) => n > 0);
    // A lost update would let two concurrent guesses both land as "the same Nth guess" —
    // atomic increments mean every reported non-zero count is unique.
    expect(new Set(nonZeroAttemptsLeft).size).toBe(nonZeroAttemptsLeft.length);

    expect(await AuthSession.countDocuments({})).toBe(0);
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

describe("POST /api/auth/telegram/resend", () => {
  it("sends a new code, resets the 2-minute window, extends Auth session expiry, and doesn't reset attempts", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    await request(app).post("/api/auth/telegram/verify").send({ sessionId, code: "000000" });

    vi.setSystemTime(Date.now() + 61 * 1000);

    const res = await request(app).post("/api/auth/telegram/resend").send({ sessionId });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("AWAITING_OTP");
    expect(res.body.data.attemptsLeft).toBe(2);
    expect(res.body.data.resendsLeft).toBe(2);

    expect(telegramSender.sent).toHaveLength(1);
    expect(telegramSender.sent[0]!.telegramId).toBe(LINKED_TELEGRAM_ID);
    const newCode = telegramSender.sent[0]!.text.match(/\d{6}/)![0];

    const session = await AuthSession.findOne({});
    expect(session!.attempts).toBe(1);
    const otpMinutesLeft = (session!.otpExpiresAt!.getTime() - Date.now()) / 60_000;
    expect(otpMinutesLeft).toBeGreaterThan(1.9);
    expect(otpMinutesLeft).toBeLessThanOrEqual(2);

    const verifyRes = await request(app)
      .post("/api/auth/telegram/verify")
      .send({ sessionId, code: newCode });
    expect(verifyRes.body.data.status).toBe("CONSUMED");
  });

  it("rejects a resend before 60s since the last send with RATE_LIMITED and a retryAfter", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    vi.setSystemTime(Date.now() + 30 * 1000);

    const res = await request(app).post("/api/auth/telegram/resend").send({ sessionId });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    expect(res.body.error.details.retryAfter).toBeGreaterThan(0);
    expect(res.body.error.details.retryAfter).toBeLessThanOrEqual(30);
    expect(res.headers["retry-after"]).toBe(String(res.body.error.details.retryAfter));

    const session = await AuthSession.findOne({});
    expect(session!.resends).toBe(0);
  });

  it("rejects a fourth resend with RATE_LIMITED even after the cooldown has passed", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();

    for (let i = 0; i < 3; i++) {
      vi.setSystemTime(Date.now() + 61 * 1000);
      const res = await request(app).post("/api/auth/telegram/resend").send({ sessionId });
      expect(res.status).toBe(200);
    }

    vi.setSystemTime(Date.now() + 61 * 1000);
    const fourth = await request(app).post("/api/auth/telegram/resend").send({ sessionId });

    expect(fourth.status).toBe(429);
    expect(fourth.body.error.code).toBe("RATE_LIMITED");
    expect(telegramSender.sent).toHaveLength(3);
  });

  it("never lets concurrent resends push the resend count past the cap of 3", async () => {
    await seedLinkedUser();
    const { sessionId } = await startAndSendCode();
    vi.setSystemTime(Date.now() + 61 * 1000);

    // Five requests race past the cooldown at once — the cap must still hold to exactly 3.
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post("/api/auth/telegram/resend").send({ sessionId })),
    );

    const succeeded = results.filter((res) => res.status === 200);
    expect(succeeded.length).toBeLessThanOrEqual(3);

    const session = await AuthSession.findOne({});
    expect(session!.resends).toBe(succeeded.length);
    expect(session!.resends).toBeLessThanOrEqual(3);
  });

  it("returns SESSION_EXPIRED for a resend outside AWAITING_OTP", async () => {
    const sessionId = await startVerifyToProfile();

    const res = await request(app).post("/api/auth/telegram/resend").send({ sessionId });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("returns SESSION_EXPIRED for a resend on an unknown session id", async () => {
    const res = await request(app).post("/api/auth/telegram/resend").send({ sessionId: "not-a-real-id" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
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
    expect(emailService.emailVerifications[0]!.data.url.startsWith(`${env.APP_URL}/verify-email?token=`)).toBe(true);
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
      expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
    }

    const sixth = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "theo@example.com" });

    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("RATE_LIMITED");
  });

  it("refuses an email whose Account has a different Linked Telegram with 409 TELEGRAM_ALREADY_LINKED, creating and sending nothing", async () => {
    await seedLinkedUser();
    const sessionId = await startVerifyToProfile();

    const res = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "theo@example.com" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await User.countDocuments({})).toBe(1);
    expect(emailService.telegramLinkConfirmations).toHaveLength(0);
  });

  it("sends a Link confirmation for an email belonging to a password-only Account, setting no cookies", async () => {
    const passwordUser = await User.create({
      displayName: "Priya Password",
      email: "priya@example.com",
      passwordHash: "not-a-real-hash",
      role: "STAFF",
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
      mustChangePassword: false,
      statusChangedAt: null,
      statusChangedBy: null,
      lastLoginAt: null,
    });
    const sessionId = await startVerifyToProfile();

    const res = await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email: "priya@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("AWAITING_EMAIL_CONFIRM");
    expect(res.headers["set-cookie"]).toBeUndefined();

    expect(emailService.telegramLinkConfirmations).toHaveLength(1);
    const sent = emailService.telegramLinkConfirmations[0]!;
    expect(sent.to).toBe("priya@example.com");
    expect(sent.data.url.startsWith(`${env.APP_URL}/link-telegram?token=`)).toBe(true);
    expect(res.body.data.devMailUrl).toBe(sent.data.url);

    const unchanged = await User.findById(passwordUser._id);
    expect(unchanged!.telegramId).toBeUndefined();

    expect((await AuthSession.findOne({}))!.status).toBe("AWAITING_EMAIL_CONFIRM");
  });
});

describe("POST /api/auth/telegram/link/confirm", () => {
  async function requestLinkConfirmation(email = "priya@example.com") {
    await createPasswordAccount(email);
    return { token: await sendLinkConfirmation(email), email };
  }

  async function createPasswordAccount(email: string) {
    await User.create({
      displayName: "Priya Password",
      email,
      passwordHash: "not-a-real-hash",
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

  async function sendLinkConfirmation(email: string) {
    const sessionId = await startVerifyToProfile();
    await request(app)
      .post("/api/auth/telegram/complete")
      .send({ sessionId, displayName: "Nadia New", email });

    const sent = emailService.telegramLinkConfirmations.at(-1)!;
    return new URL(sent.data.url).searchParams.get("token")!;
  }

  it("attaches Telegram, returns { linked: true }, issues no Device session, and does not change email verification", async () => {
    const { token, email } = await requestLinkConfirmation();

    const res = await request(app).post("/api/auth/telegram/link/confirm").send({ token });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ linked: true });
    expect(res.headers["set-cookie"]).toBeUndefined();

    const account = await User.findOne({ email });
    expect(account!.telegramId).toBe(UNKNOWN_TELEGRAM_ID);
    expect(account!.telegramUsername).toBe("nadia_tg");
    expect(account!.emailVerified).toBe(true);
  });

  it("reaches the same Account as password sign-in once Telegram signs in after confirmation", async () => {
    const { token, email } = await requestLinkConfirmation();
    await request(app).post("/api/auth/telegram/link/confirm").send({ token });
    const account = await User.findOne({ email });

    const start = await request(app).post("/api/auth/telegram/session").send();
    const nonce = deepLinkNonce(start.body.data.deepLink);
    const sent = await runBotStart(nonce, { fromId: UNKNOWN_TELEGRAM_ID, username: "nadia_tg" });
    const code = sent[0]!.text.match(/\d{6}/)![0];

    const verifyRes = await request(app)
      .post("/api/auth/telegram/verify")
      .send({ sessionId: start.body.data.sessionId, code });

    expect(verifyRes.body.data.status).toBe("CONSUMED");
    expect(verifyRes.body.data.user._id).toBe(String(account!._id));
  });

  it("returns TOKEN_INVALID for a reused or unknown token", async () => {
    const { token } = await requestLinkConfirmation();

    const first = await request(app).post("/api/auth/telegram/link/confirm").send({ token });
    expect(first.status).toBe(200);

    const reused = await request(app).post("/api/auth/telegram/link/confirm").send({ token });
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe("TOKEN_INVALID");

    const unknown = await request(app)
      .post("/api/auth/telegram/link/confirm")
      .send({ token: "not-a-real-token" });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe("TOKEN_INVALID");
  });

  it("returns TOKEN_INVALID for a link superseded by a newer confirmation email", async () => {
    const { token: olderToken, email } = await requestLinkConfirmation();
    const newerToken = await sendLinkConfirmation(email);

    const older = await request(app).post("/api/auth/telegram/link/confirm").send({ token: olderToken });
    expect(older.status).toBe(401);
    expect(older.body.error.code).toBe("TOKEN_INVALID");

    const newer = await request(app).post("/api/auth/telegram/link/confirm").send({ token: newerToken });
    expect(newer.status).toBe(200);
  });

  it("returns TOKEN_EXPIRED after 30 minutes", async () => {
    const { token } = await requestLinkConfirmation();
    vi.setSystemTime(Date.now() + 30 * 60 * 1000 + 1000);

    const res = await request(app).post("/api/auth/telegram/link/confirm").send({ token });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("TOKEN_EXPIRED");
  });

  it("returns TELEGRAM_ALREADY_LINKED and changes nothing if the target Account gained a Linked Telegram since the email was sent", async () => {
    const { token, email } = await requestLinkConfirmation();
    const account = await User.findOne({ email });
    account!.telegramId = 999_888_777;
    await account!.save();

    const res = await request(app).post("/api/auth/telegram/link/confirm").send({ token });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
    const unchanged = await User.findOne({ email });
    expect(unchanged!.telegramId).toBe(999_888_777);
  });

  it("returns TELEGRAM_ALREADY_LINKED if the Telegram id was linked to another Account since the email was sent", async () => {
    const { token, email } = await requestLinkConfirmation();
    await User.create({
      displayName: "Someone Else",
      email: "else@example.com",
      telegramId: UNKNOWN_TELEGRAM_ID,
      telegramUsername: "nadia_tg",
      role: "STAFF",
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
      mustChangePassword: false,
      statusChangedAt: null,
      statusChangedBy: null,
      lastLoginAt: null,
    });

    const res = await request(app).post("/api/auth/telegram/link/confirm").send({ token });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
    const unchanged = await User.findOne({ email });
    expect(unchanged!.telegramId).toBeUndefined();
  });
});

describe("email Dispatch (through Telegram completion)", () => {
  async function createPasswordAccount(email = "priya@example.com") {
    return User.create({
      displayName: "Priya Password",
      email,
      passwordHash: "not-a-real-hash",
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

  async function completeWithEmail(email: string) {
    const sessionId = await startVerifyToProfile();
    return request(app).post("/api/auth/telegram/complete").send({ sessionId, displayName: "Nadia New", email });
  }

  it("retries a failing send and delivers on the third attempt, leaving no failure recorded", async () => {
    const account = await createPasswordAccount();
    emailService.failNextSends(2);

    const res = await completeWithEmail(account.email);
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(emailService.attempts).toBe(3);
    expect(emailService.telegramLinkConfirmations).toHaveLength(1);
    const reloaded = await User.findById(account._id);
    expect(reloaded!.lastEmailFailedAt).toBeNull();
    expect(reloaded!.lastEmailFailedType).toBeNull();
  });

  it("stops after 3 attempts, never fails the request, and records the failure on the Account", async () => {
    const account = await createPasswordAccount();
    emailService.failNextSends(10);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await completeWithEmail(account.email);
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("AWAITING_EMAIL_CONFIRM");
    expect(emailService.attempts).toBe(3);
    expect(emailService.telegramLinkConfirmations).toHaveLength(0);

    const reloaded = await User.findById(account._id);
    expect(reloaded!.lastEmailFailedAt).toBeInstanceOf(Date);
    expect(reloaded!.lastEmailFailedType).toBe("TELEGRAM_LINK");
    errorSpy.mockRestore();
  });

  it("records a failed Email verification for a Telegram-created Account without failing sign-up", async () => {
    await seedLinkedUser();
    emailService.failNextSends(10);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await completeWithEmail("nadia@example.com");
    await waitForEmailDispatches();

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CONSUMED");
    const created = await User.findOne({ email: "nadia@example.com" });
    expect(created!.lastEmailFailedType).toBe("EMAIL_VERIFY");
    errorSpy.mockRestore();
  });

  it("clears the recorded failure once a later email to the Account succeeds", async () => {
    const account = await createPasswordAccount();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    emailService.failNextSends(3);
    await completeWithEmail(account.email);
    await waitForEmailDispatches();
    expect((await User.findById(account._id))!.lastEmailFailedAt).toBeInstanceOf(Date);

    await completeWithEmail(account.email);
    await waitForEmailDispatches();

    const reloaded = await User.findById(account._id);
    expect(emailService.telegramLinkConfirmations).toHaveLength(1);
    expect(reloaded!.lastEmailFailedAt).toBeNull();
    expect(reloaded!.lastEmailFailedType).toBeNull();
    errorSpy.mockRestore();
  });

  it("logs the Account id, message type and error on permanent failure, but never the link or token", async () => {
    const account = await createPasswordAccount();
    emailService.failNextSends(10);
    const logged: string[] = [];
    const capture = (...args: unknown[]) => {
      logged.push(args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a))).join(" "));
    };
    const spies = [
      vi.spyOn(console, "log").mockImplementation(capture),
      vi.spyOn(console, "warn").mockImplementation(capture),
      vi.spyOn(console, "error").mockImplementation(capture),
    ];

    const res = await completeWithEmail(account.email);
    await waitForEmailDispatches();
    spies.forEach((spy) => spy.mockRestore());

    const token = new URL(res.body.data.devMailUrl as string).searchParams.get("token")!;
    const output = logged.join("\n");
    expect(output).toContain(String(account._id));
    expect(output).toContain("TELEGRAM_LINK");
    expect(output).toContain("Simulated mail provider outage");
    expect(output).not.toContain(token);
    expect(output).not.toContain("link-telegram");
  });
});
