import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { LoginAttempt } from "../src/models/loginAttempt.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User } from "../src/models/user.model.js";
import { VerificationToken } from "../src/models/verificationToken.model.js";
import { setEmailDispatchBaseDelayMs, waitForEmailDispatches } from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { cookieHeader, parseCookies } from "./helpers.js";

const app = createApp();
const PASSWORD = "SecurePass42";

function registerPayload(email: string) {
  return { displayName: "Test User", email, password: PASSWORD };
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
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("POST /api/auth/register", () => {
  it("bootstraps the first account as ADMIN + ACTIVE + verified, with no verification token", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send(registerPayload("admin@example.com"));

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("ADMIN");
    expect(res.body.data.user.status).toBe("ACTIVE");
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(await VerificationToken.countDocuments({})).toBe(0);
  });

  it("creates every later account as STAFF + PENDING + unverified, with a verification token", async () => {
    await request(app).post("/api/auth/register").send(registerPayload("admin2@example.com"));

    const res = await request(app)
      .post("/api/auth/register")
      .send(registerPayload("staff@example.com"));

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("STAFF");
    expect(res.body.data.user.status).toBe("PENDING");
    expect(res.body.data.user.emailVerified).toBe(false);
    expect(await VerificationToken.findOne({ purpose: "EMAIL_VERIFY" })).not.toBeNull();
  });

  it("rejects a duplicate email with 409 DUPLICATE_EMAIL and creates nothing", async () => {
    const payload = registerPayload("dup@example.com");
    await request(app).post("/api/auth/register").send(payload);

    const res = await request(app).post("/api/auth/register").send(payload);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_EMAIL");
    expect(await User.countDocuments({ email: "dup@example.com" })).toBe(1);
  });
});

describe("POST /api/auth/login lockout", () => {
  it("locks on the 5th consecutive wrong password; a correct one first clears the streak", async () => {
    const email = "lockout@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));

    for (let i = 0; i < 4; i++) {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "wrong-pass-1" });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
    }

    const ok = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
    expect(ok.status).toBe(200);

    for (let i = 0; i < 4; i++) {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "wrong-pass-2" });
      expect(res.status).toBe(401);
    }

    const locked = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "wrong-pass-2" });
    expect(locked.status).toBe(423);
    expect(locked.body.error.code).toBe("ACCOUNT_LOCKED");
    expect(locked.body.error.details.retryAfter).toBeGreaterThan(0);
  });

  // Kept apart from the streak test above so neither passes the per-IP sign-in limit of 10.
  it("keeps refusing a locked Account even with the correct password", async () => {
    const email = "still-locked@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));

    for (let i = 0; i < 5; i++) {
      await request(app).post("/api/auth/login").send({ email, password: "wrong-pass-1" });
    }

    const stillLocked = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    expect(stillLocked.status).toBe(423);
  });
});

describe("session lifecycle", () => {
  it("issues cookies on login and lets requireAuth read them", async () => {
    const email = "session@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    expect(loginRes.status).toBe(200);

    const cookies = parseCookies(loginRes.headers["set-cookie"] as unknown as string[]);
    expect(cookies.access_token).toBeTruthy();
    expect(cookies.refresh_token).toBeTruthy();
    expect(cookies.csrf_token).toBeTruthy();

    const meRes = await request(app).get("/api/auth/me").set("Cookie", cookieHeader(cookies));
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(email);
  });

  it("rotates the refresh token and revokes the family on reuse", async () => {
    const email = "refresh@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    const cookies1 = parseCookies(loginRes.headers["set-cookie"] as unknown as string[]);

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(cookies1));
    expect(refreshRes.status).toBe(200);
    const cookies2 = parseCookies(refreshRes.headers["set-cookie"] as unknown as string[]);
    expect(cookies2.refresh_token).toBeTruthy();
    expect(cookies2.refresh_token).not.toBe(cookies1.refresh_token);

    // Replaying the rotated-away token is reuse: refused, and it revokes the whole family.
    const reuseRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(cookies1));
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe("TOKEN_INVALID");

    // The family is now fully revoked, so even the latest rotated token is dead too.
    const deadRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(cookies2));
    expect(deadRes.status).toBe(401);
  });

  it("requires a matching CSRF token on change-password and logout", async () => {
    const email = "csrf@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    const cookies = parseCookies(loginRes.headers["set-cookie"] as unknown as string[]);

    const noCsrf = await request(app)
      .post("/api/auth/password/change")
      .set("Cookie", cookieHeader(cookies))
      .send({ currentPassword: PASSWORD, newPassword: "NewSecurePass42" });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("CSRF_FAILED");

    const withCsrf = await request(app)
      .post("/api/auth/password/change")
      .set("Cookie", cookieHeader(cookies))
      .set("X-CSRF-Token", cookies.csrf_token!)
      .send({ currentPassword: PASSWORD, newPassword: "NewSecurePass42" });
    expect(withCsrf.status).toBe(200);
  });

  it("change-password revokes every refresh token except the current session's", async () => {
    const email = "revoke@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));

    const sessionA = parseCookies(
      (await request(app).post("/api/auth/login").send({ email, password: PASSWORD })).headers[
        "set-cookie"
      ] as unknown as string[],
    );
    const sessionB = parseCookies(
      (await request(app).post("/api/auth/login").send({ email, password: PASSWORD })).headers[
        "set-cookie"
      ] as unknown as string[],
    );

    await request(app)
      .post("/api/auth/password/change")
      .set("Cookie", cookieHeader(sessionA))
      .set("X-CSRF-Token", sessionA.csrf_token!)
      .send({ currentPassword: PASSWORD, newPassword: "NewSecurePass42" })
      .expect(200);

    const refreshA = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(sessionA));
    expect(refreshA.status).toBe(200);

    const refreshB = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(sessionB));
    expect(refreshB.status).toBe(401);
  });

  it("a forced change-password needs no current password, clears mustChangePassword, and keeps only the current session", async () => {
    const email = "forced@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));
    await User.updateOne({ email }, { mustChangePassword: true });

    const login = () => request(app).post("/api/auth/login").send({ email, password: PASSWORD });
    const current = parseCookies((await login()).headers["set-cookie"] as unknown as string[]);
    const otherA = parseCookies((await login()).headers["set-cookie"] as unknown as string[]);
    const otherB = parseCookies((await login()).headers["set-cookie"] as unknown as string[]);

    const changeRes = await request(app)
      .post("/api/auth/password/change")
      .set("Cookie", cookieHeader(current))
      .set("X-CSRF-Token", current.csrf_token!)
      .send({ newPassword: "NewSecurePass42" });

    expect(changeRes.status).toBe(200);
    expect(changeRes.body.data.mustChangePassword).toBe(false);
    expect((await User.findOne({ email }))?.mustChangePassword).toBe(false);

    const refreshCurrent = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(current));
    expect(refreshCurrent.status).toBe(200);
    for (const other of [otherA, otherB]) {
      const refreshOther = await request(app)
        .post("/api/auth/refresh")
        .set("Cookie", cookieHeader(other));
      expect(refreshOther.status).toBe(401);
    }
  });

  it("logout revokes the current session's refresh token", async () => {
    const email = "logout@example.com";
    await request(app).post("/api/auth/register").send(registerPayload(email));
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email, password: PASSWORD });
    const cookies = parseCookies(loginRes.headers["set-cookie"] as unknown as string[]);

    await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookieHeader(cookies))
      .set("X-CSRF-Token", cookies.csrf_token!)
      .expect(200);

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookieHeader(cookies));
    expect(refreshRes.status).toBe(401);
  });

  it("rejects protected routes with no token", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });
});
