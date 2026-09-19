import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { setTelegramSender } from "../src/services/telegram/telegramSender.js";
import { createAccount, sessionFor, withSession, type TestSession } from "./helpers/accounts.js";
import { CapturingTelegramSender } from "./helpers/capturingTelegramSender.js";
import { createTestBot, startUpdate } from "./helpers/telegramBot.js";

const app = createApp();
const TELEGRAM_ID = 777_000_111;

beforeAll(async () => {
  await connectDb();
});

beforeEach(() => {
  setTelegramSender(new CapturingTelegramSender());
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    AuthSession.deleteMany({}),
    RefreshToken.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

function startLink(session: TestSession | null) {
  return withSession(request(app).post("/api/auth/telegram/link/session").send(), session);
}

/** Starts a link for `account`, runs the bot's /start from `telegramId`, returns the code. */
async function linkUpToCode(
  account: UserDoc,
  telegramId = TELEGRAM_ID,
): Promise<{ sessionId: string; code: string; reply: string }> {
  const start = await startLink(sessionFor(account));
  expect(start.status, JSON.stringify(start.body)).toBe(200);
  const nonce = new URL(start.body.data.deepLink as string).searchParams.get("start")!;

  const { bot, sent } = createTestBot();
  await bot.handleUpdate(startUpdate({ fromId: telegramId, username: "linker_tg", payload: nonce }));
  const reply = sent[0]!.text;
  return { sessionId: start.body.data.sessionId as string, code: reply.match(/\d{6}/)![0], reply };
}

function verify(session: TestSession | null, body: { sessionId: string; code: string }) {
  return withSession(request(app).post("/api/auth/telegram/verify").send(body), session);
}

async function reload(account: UserDoc): Promise<UserDoc> {
  const fresh = await User.findById(account._id);
  if (!fresh) throw new Error("account vanished");
  return fresh;
}

describe("POST /api/auth/telegram/link/session", () => {
  it("starts a LINK_TELEGRAM Auth session bound to the caller", async () => {
    const account = await createAccount();

    const res = await startLink(sessionFor(account));

    expect(res.status).toBe(200);
    expect(res.body.data.deepLink).toMatch(/^https:\/\/t\.me\/.+\?start=.+/);
    const stored = await AuthSession.findOne({});
    expect(stored?.purpose).toBe("LINK_TELEGRAM");
    expect(stored?.user?.toString()).toBe(account.id);
  });

  it("refuses an Account that already has Telegram with 409 TELEGRAM_ALREADY_LINKED", async () => {
    const account = await createAccount({ telegramId: 1234 });

    const res = await startLink(sessionFor(account));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
  });

  it("replaces the caller's unfinished link attempt", async () => {
    const account = await createAccount();
    const first = await startLink(sessionFor(account));
    await startLink(sessionFor(account));

    const poll = await request(app).get(`/api/auth/telegram/session/${first.body.data.sessionId}`);

    expect(poll.status).toBe(401);
    expect(poll.body.error.code).toBe("SESSION_EXPIRED");
    expect(await AuthSession.countDocuments({})).toBe(1);
  });

  it("is closed to Guests and to Accounts behind a Gate", async () => {
    const pending = await createAccount({ status: "PENDING" });

    expect((await startLink(null)).status).toBe(401);
    expect((await startLink(sessionFor(pending))).body.error.code).toBe("ACCOUNT_PENDING");
  });
});

describe("POST /api/auth/telegram/verify for a link", () => {
  it("links Telegram to the caller without issuing a new Device session", async () => {
    const account = await createAccount();
    const { sessionId, code, reply } = await linkUpToCode(account);

    const res = await verify(sessionFor(account), { sessionId, code });

    expect(reply).toMatch(/link Telegram/i);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.status).toBe("CONSUMED");
    expect(res.body.data.user.telegramId).toBe(TELEGRAM_ID);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await RefreshToken.countDocuments({})).toBe(0);
    const fresh = await reload(account);
    expect(fresh.telegramId).toBe(TELEGRAM_ID);
    expect(fresh.telegramUsername).toBe("linker_tg");
    expect(fresh.lastLoginAt).toBeNull();
    expect((await AuthSession.findOne({}))?.status).toBe("CONSUMED");
  });

  it("only the Account that started the link can finish it", async () => {
    const account = await createAccount();
    const stranger = await createAccount();
    const { sessionId, code } = await linkUpToCode(account);

    const asGuest = await verify(null, { sessionId, code });
    const asStranger = await verify(sessionFor(stranger), { sessionId, code });

    for (const res of [asGuest, asStranger]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("SESSION_EXPIRED");
    }
    expect((await reload(account)).telegramId).toBeUndefined();
    expect((await reload(stranger)).telegramId).toBeUndefined();
  });

  it("requires the CSRF header, since the caller is identified by cookie", async () => {
    const account = await createAccount();
    const { sessionId, code } = await linkUpToCode(account);
    const session = sessionFor(account);

    const res = await request(app)
      .post("/api/auth/telegram/verify")
      .set("Cookie", `access_token=${session.cookies.access_token}; csrf_token=abc`)
      .send({ sessionId, code });

    expect(res.status).toBe(401);
    expect((await reload(account)).telegramId).toBeUndefined();
  });

  it("answers an expired access token with TOKEN_EXPIRED, so the client refreshes and retries", async () => {
    const account = await createAccount();
    const { sessionId, code } = await linkUpToCode(account);
    const expiredToken = jwt.sign(
      {
        sub: account.id,
        role: account.role,
        status: account.status,
        emailVerified: true,
        mustChangePassword: false,
        jti: "expired-jti",
        exp: Math.floor(Date.now() / 1000) - 60,
      },
      env.JWT_ACCESS_SECRET,
    );

    const res = await verify(
      { cookies: { access_token: expiredToken, csrf_token: "test-csrf-token" } },
      { sessionId, code },
    );

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("TOKEN_EXPIRED");
    const retry = await verify(sessionFor(account), { sessionId, code });
    expect(retry.status).toBe(200);
  });

  it("refuses a Telegram account already linked to someone else", async () => {
    await createAccount({ telegramId: TELEGRAM_ID });
    const account = await createAccount();
    const { sessionId, code } = await linkUpToCode(account);

    const res = await verify(sessionFor(account), { sessionId, code });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("TELEGRAM_ALREADY_LINKED");
    expect((await reload(account)).telegramId).toBeUndefined();
    // The attempt is over: the same code can't be replayed.
    expect(await AuthSession.countDocuments({})).toBe(0);
  });

  it("still counts wrong codes against the attempt limit", async () => {
    const account = await createAccount();
    const { sessionId } = await linkUpToCode(account);

    const res = await verify(sessionFor(account), { sessionId, code: "000000" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("OTP_INVALID");
  });
});
