import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { hashPassword } from "../src/lib/password.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { cookieHeader, parseCookies } from "./helpers.js";

const app = createApp();
const PASSWORD = "SecurePass42";

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({}), RateLimitHit.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function accountWithRealPassword(overrides: Parameters<typeof createAccount>[0] = {}) {
  return createAccount({ passwordHash: await hashPassword(PASSWORD), ...overrides });
}

/** A real sign-in, so the Device session is backed by a RefreshToken family. */
async function signIn(account: UserDoc, userAgent = "test-agent"): Promise<Record<string, string>> {
  const res = await request(app)
    .post("/api/auth/login")
    .set("User-Agent", userAgent)
    .send({ email: account.email, password: PASSWORD });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return parseCookies(res.headers["set-cookie"] as unknown as string[]);
}

function asDevice(test: request.Test, cookies: Record<string, string>): request.Test {
  return test.set("Cookie", cookieHeader(cookies)).set("X-CSRF-Token", cookies.csrf_token ?? "");
}

async function reload(account: UserDoc): Promise<UserDoc> {
  const fresh = await User.findById(account._id);
  if (!fresh) throw new Error("account vanished");
  return fresh;
}

describe("GET /api/auth/sessions", () => {
  it("lists one entry per sign-in, flags the caller's own, and survives rotation", async () => {
    const account = await accountWithRealPassword();
    const laptop = await signIn(account, "Laptop Browser");
    await signIn(account, "Phone Browser");

    const refreshed = await request(app)
      .post("/api/auth/refresh")
      .set("User-Agent", "Laptop Browser")
      .set("Cookie", cookieHeader(laptop));
    expect(refreshed.status).toBe(200);
    const laptopNow = { ...laptop, ...parseCookies(refreshed.headers["set-cookie"] as unknown as string[]) };

    const res = await asDevice(request(app).get("/api/auth/sessions"), laptopNow);

    expect(res.status).toBe(200);
    const sessions = res.body.data.sessions as Array<{ userAgent?: string; current: boolean }>;
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((s) => s.current)).toEqual([
      expect.objectContaining({ userAgent: "Laptop Browser", current: true }),
    ]);
    expect(sessions.find((s) => !s.current)?.userAgent).toBe("Phone Browser");
  });

  it("omits signed-out and expired sessions", async () => {
    const account = await accountWithRealPassword();
    const current = await signIn(account);
    const signedOut = await signIn(account);
    await asDevice(request(app).post("/api/auth/logout"), signedOut).expect(200);
    const expired = await signIn(account);
    const expiredJti = (await RefreshToken.find({ user: account._id }).sort({ createdAt: -1 }))[0]!.jti;
    await RefreshToken.updateOne({ jti: expiredJti }, { expiresAt: new Date(Date.now() - 1000) });
    expect(expired.refresh_token).toBeTruthy();

    const res = await asDevice(request(app).get("/api/auth/sessions"), current);

    expect(res.body.data.sessions).toHaveLength(1);
    expect(res.body.data.sessions[0].current).toBe(true);
  });

  it("never shows another Account's sessions", async () => {
    const me = await accountWithRealPassword();
    const other = await accountWithRealPassword();
    await signIn(other);
    const mine = await signIn(me);

    const res = await asDevice(request(app).get("/api/auth/sessions"), mine);

    expect(res.body.data.sessions).toHaveLength(1);
  });

  it("is closed to an Account behind a Gate", async () => {
    const pending = await createAccount({ status: "PENDING" });

    const res = await withSession(request(app).get("/api/auth/sessions"), sessionFor(pending));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_PENDING");
  });
});

describe("POST /api/auth/logout-all", () => {
  it("signs out every Device session, including this one, and clears the cookies", async () => {
    const account = await accountWithRealPassword();
    const current = await signIn(account);
    const other = await signIn(account);

    const res = await asDevice(request(app).post("/api/auth/logout-all"), current);

    expect(res.status).toBe(204);
    const cleared = (res.headers["set-cookie"] as unknown as string[]).join("\n");
    expect(cleared).toMatch(/access_token=;/);
    for (const device of [current, other]) {
      const refresh = await request(app).post("/api/auth/refresh").set("Cookie", cookieHeader(device));
      expect(refresh.status).toBe(401);
    }
  });

  it("requires the CSRF header", async () => {
    const account = await accountWithRealPassword();
    const current = await signIn(account);

    const res = await request(app).post("/api/auth/logout-all").set("Cookie", cookieHeader(current));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_FAILED");
  });
});

describe("PATCH /api/auth/profile", () => {
  it("renames the caller", async () => {
    const account = await createAccount();

    const res = await withSession(
      request(app).patch("/api/auth/profile").send({ displayName: "Renamed Person" }),
      sessionFor(account),
    );

    expect(res.status).toBe(200);
    expect(res.body.data.displayName).toBe("Renamed Person");
    expect((await reload(account)).displayName).toBe("Renamed Person");
  });

  it("validates the name with the shared schema", async () => {
    const account = await createAccount();

    const res = await withSession(
      request(app).patch("/api/auth/profile").send({ displayName: "" }),
      sessionFor(account),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /api/auth/password/set", () => {
  it("adds a password to a Telegram-only Account, which can then sign in with it", async () => {
    const account = await createAccount({ passwordHash: undefined, telegramId: 4242 });

    const res = await withSession(
      request(app).post("/api/auth/password/set").send({ password: PASSWORD }),
      sessionFor(account),
    );

    expect(res.status).toBe(200);
    expect(res.body.data.hasPassword).toBe(true);
    const login = await request(app).post("/api/auth/login").send({ email: account.email, password: PASSWORD });
    expect(login.status).toBe(200);
  });

  it("refuses an Account that already has a password with 409 PASSWORD_ALREADY_SET", async () => {
    const account = await createAccount();

    const res = await withSession(
      request(app).post("/api/auth/password/set").send({ password: PASSWORD }),
      sessionFor(account),
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("PASSWORD_ALREADY_SET");
  });

  it("enforces the shared password policy", async () => {
    const account = await createAccount({ passwordHash: undefined, telegramId: 4243 });

    const res = await withSession(
      request(app).post("/api/auth/password/set").send({ password: "short" }),
      sessionFor(account),
    );

    expect(res.status).toBe(400);
    expect((await reload(account)).passwordHash).toBeUndefined();
  });
});

describe("DELETE /api/auth/credentials/:method", () => {
  it("removes the password when Telegram remains", async () => {
    const account = await createAccount({ telegramId: 5151, telegramUsername: "both" });

    const res = await withSession(request(app).delete("/api/auth/credentials/password"), sessionFor(account));

    expect(res.status).toBe(200);
    expect(res.body.data.hasPassword).toBe(false);
    expect((await reload(account)).passwordHash).toBeUndefined();
  });

  it("removes Telegram when a password remains", async () => {
    const account = await createAccount({ telegramId: 5152, telegramUsername: "both" });

    const res = await withSession(request(app).delete("/api/auth/credentials/telegram"), sessionFor(account));

    expect(res.status).toBe(200);
    expect(res.body.data.telegramId).toBeUndefined();
    const fresh = await reload(account);
    expect(fresh.telegramId).toBeUndefined();
    expect(fresh.telegramUsername).toBeUndefined();
  });

  it("refuses to remove the only Credential with 409 LAST_CREDENTIAL", async () => {
    const passwordOnly = await createAccount();
    const telegramOnly = await createAccount({ passwordHash: undefined, telegramId: 5153 });

    const noPassword = await withSession(
      request(app).delete("/api/auth/credentials/password"),
      sessionFor(passwordOnly),
    );
    const noTelegram = await withSession(
      request(app).delete("/api/auth/credentials/telegram"),
      sessionFor(telegramOnly),
    );

    expect(noPassword.status).toBe(409);
    expect(noPassword.body.error.code).toBe("LAST_CREDENTIAL");
    expect(noTelegram.status).toBe(409);
    expect(noTelegram.body.error.code).toBe("LAST_CREDENTIAL");
    expect((await reload(passwordOnly)).passwordHash).toBeTruthy();
    expect((await reload(telegramOnly)).telegramId).toBe(5153);
  });

  it("removing a Credential the Account doesn't have is a no-op", async () => {
    const passwordOnly = await createAccount();

    const res = await withSession(request(app).delete("/api/auth/credentials/telegram"), sessionFor(passwordOnly));

    expect(res.status).toBe(200);
    expect((await reload(passwordOnly)).passwordHash).toBeTruthy();
  });

  it("never lets two concurrent removals leave the Account with no Credential", async () => {
    const account = await createAccount({ telegramId: 5154 });
    const session = sessionFor(account);

    const results = await Promise.all([
      withSession(request(app).delete("/api/auth/credentials/password"), session),
      withSession(request(app).delete("/api/auth/credentials/telegram"), session),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const fresh = await reload(account);
    expect(Boolean(fresh.passwordHash) || fresh.telegramId != null).toBe(true);
  });

  it("rejects an unknown method", async () => {
    const account = await createAccount();

    const res = await withSession(request(app).delete("/api/auth/credentials/email"), sessionFor(account));

    expect(res.status).toBe(400);
  });
});
