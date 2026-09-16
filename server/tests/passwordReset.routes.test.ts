import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { LoginAttempt } from "../src/models/loginAttempt.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User } from "../src/models/user.model.js";
import {
  VERIFICATION_TOKEN_TTL_MS,
  VerificationToken,
} from "../src/models/verificationToken.model.js";
import { waitForPasswordResetRequests } from "../src/services/auth/passwordReset.service.js";
import {
  setEmailDispatchBaseDelayMs,
  waitForEmailDispatches,
} from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { parseCookies } from "./helpers.js";

const app = createApp();
const PASSWORD = "SecurePass42";
const NEW_PASSWORD = "BrandNewPass77";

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
  vi.restoreAllMocks();
  await settle();
  vi.useRealTimers();
  await Promise.all([
    User.deleteMany({}),
    RefreshToken.deleteMany({}),
    VerificationToken.deleteMany({}),
    LoginAttempt.deleteMany({}),
    RateLimitHit.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function settle(): Promise<void> {
  await waitForPasswordResetRequests();
  await waitForEmailDispatches();
}

function register(email: string, displayName = "Test User") {
  return request(app).post("/api/auth/register").send({ displayName, email, password: PASSWORD });
}

function login(email: string, password = PASSWORD) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function requestReset(email: string) {
  return request(app).post("/api/auth/password/reset/request").send({ email });
}

function checkReset(token: string) {
  return request(app).get("/api/auth/password/reset/check").query({ token });
}

function completeReset(token: string, newPassword = NEW_PASSWORD) {
  return request(app).post("/api/auth/password/reset/complete").send({ token, newPassword });
}

function tokenFrom(url: string): string {
  return new URL(url).searchParams.get("token")!;
}

/** The bootstrap admin is verified on registration, so it can receive a reset link. */
async function verifiedAccountResetToken(email = "admin@example.com"): Promise<string> {
  await register(email);
  await requestReset(email);
  await settle();
  return tokenFrom(emailService.passwordResets.at(-1)!.data.url);
}

describe("POST /api/auth/password/reset/request", () => {
  it("returns an identical empty 204 for a real and an unknown email", async () => {
    await register("admin@example.com");

    const real = await requestReset("admin@example.com");
    const unknown = await requestReset("nobody@example.com");

    for (const res of [real, unknown]) {
      expect(res.status).toBe(204);
      expect(res.text).toBe("");
    }
    expect(real.headers["content-length"]).toBe(unknown.headers["content-length"]);
    expect(real.headers["content-type"]).toBe(unknown.headers["content-type"]);
  });

  it("responds before the Account lookup has finished", async () => {
    await register("admin@example.com");
    const findOne = User.findOne.bind(User);
    let releaseLookup!: () => void;
    const lookupGate = new Promise<void>((resolve) => {
      releaseLookup = resolve;
    });
    const lookups: unknown[] = [];
    vi.spyOn(User, "findOne").mockImplementation(((filter: unknown) => {
      lookups.push(filter);
      return lookupGate.then(() => findOne(filter as Parameters<typeof findOne>[0]));
    }) as unknown as typeof User.findOne);

    const res = await requestReset("admin@example.com");

    expect(res.status).toBe(204);
    expect(emailService.passwordResets).toHaveLength(0);

    releaseLookup();
    await settle();
    expect(lookups).toEqual([{ email: "admin@example.com" }]);
    expect(emailService.passwordResets).toHaveLength(1);
  });

  it("sends a reset link to a verified Account", async () => {
    await register("admin@example.com", "Ada Admin");

    await requestReset("admin@example.com");
    await settle();

    expect(emailService.passwordResets).toHaveLength(1);
    const sent = emailService.passwordResets[0]!;
    expect(sent.to).toBe("admin@example.com");
    expect(sent.data.displayName).toBe("Ada Admin");
    expect(new URL(sent.data.url).pathname).toBe("/reset-password");
  });

  it("sends an Email verification link instead to an unverified Account", async () => {
    await register("admin@example.com");
    await register("staff@example.com");
    await settle();
    const verificationsBefore = emailService.emailVerifications.length;

    await requestReset("staff@example.com");
    await settle();

    expect(emailService.passwordResets).toHaveLength(0);
    expect(emailService.emailVerifications).toHaveLength(verificationsBefore + 1);
    expect(emailService.emailVerifications.at(-1)!.to).toBe("staff@example.com");
  });

  it("sends nothing for an unknown email", async () => {
    await requestReset("nobody@example.com");
    await settle();

    expect(emailService.attempts).toBe(0);
  });

  it("limits each email to 3 requests an hour, counting unknown emails too", async () => {
    for (const email of ["admin@example.com", "nobody@example.com"]) {
      if (email === "admin@example.com") await register(email);
      // Both emails come from one test IP; clear its 5/h budget so only the email limit is measured.
      await RateLimitHit.deleteMany({ key: /^password-reset:ip:/ });
      for (let i = 0; i < 3; i++) {
        expect((await requestReset(email)).status).toBe(204);
      }

      const limited = await requestReset(email);
      expect(limited.status).toBe(429);
      expect(limited.body.error.code).toBe("RATE_LIMITED");
      expect(limited.body.error.details.retryAfter).toBeGreaterThan(0);
      expect(limited.headers["retry-after"]).toBe(String(limited.body.error.details.retryAfter));
    }
  });

  it("limits each IP to 5 requests an hour across emails", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await requestReset(`person${i}@example.com`)).status).toBe(204);
    }

    const limited = await requestReset("another@example.com");
    expect(limited.status).toBe(429);
    expect(limited.body.error.details.retryAfter).toBeGreaterThan(0);
    expect(limited.headers["retry-after"]).toBe(String(limited.body.error.details.retryAfter));
  });
});

describe("GET /api/auth/password/reset/check", () => {
  it("reports a live link as valid without consuming it", async () => {
    const token = await verifiedAccountResetToken();

    for (let i = 0; i < 2; i++) {
      const res = await checkReset(token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { valid: true } });
    }
    expect((await completeReset(token)).status).toBe(204);
  });

  it("returns TOKEN_INVALID for an unknown token", async () => {
    const res = await checkReset("not-a-real-token");
    expect(res.body.error.code).toBe("TOKEN_INVALID");
  });

  it("returns TOKEN_EXPIRED after 60 minutes", async () => {
    const token = await verifiedAccountResetToken();

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + VERIFICATION_TOKEN_TTL_MS.PASSWORD_RESET + 1000);

    expect((await checkReset(token)).body.error.code).toBe("TOKEN_EXPIRED");
    expect((await completeReset(token)).body.error.code).toBe("TOKEN_EXPIRED");
  });

  it("stops accepting an older link once a newer one is requested", async () => {
    const oldToken = await verifiedAccountResetToken();
    await requestReset("admin@example.com");
    await settle();

    expect((await checkReset(oldToken)).body.error.code).toBe("TOKEN_INVALID");
  });
});

describe("POST /api/auth/password/reset/complete", () => {
  it("sets the new password, issues no session, and is single-use", async () => {
    const token = await verifiedAccountResetToken();

    const res = await completeReset(token);
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(res.headers["set-cookie"]).toBeUndefined();

    expect((await login("admin@example.com")).status).toBe(401);
    expect((await login("admin@example.com", NEW_PASSWORD)).status).toBe(200);

    const reuse = await completeReset(token, "YetAnotherPass99");
    expect(reuse.body.error.code).toBe("TOKEN_INVALID");
  });

  it("revokes every refresh token for the Account", async () => {
    const registered = await register("admin@example.com");
    const sessions = [
      parseCookies(registered.headers["set-cookie"] as unknown as string[]),
      parseCookies((await login("admin@example.com")).headers["set-cookie"] as unknown as string[]),
    ];
    await requestReset("admin@example.com");
    await settle();

    await completeReset(tokenFrom(emailService.passwordResets[0]!.data.url));

    for (const session of sessions) {
      const refreshed = await request(app)
        .post("/api/auth/refresh")
        .set("Cookie", `refresh_token=${session.refresh_token}`);
      expect(refreshed.status).toBe(401);
    }
  });

  it("clears mustChangePassword", async () => {
    const token = await verifiedAccountResetToken();
    await User.updateOne({ email: "admin@example.com" }, { mustChangePassword: true });

    await completeReset(token);

    const signedIn = await login("admin@example.com", NEW_PASSWORD);
    expect(signedIn.body.data.mustChangePassword).toBe(false);
  });

  it("lifts an active lockout so sign-in works immediately", async () => {
    await register("admin@example.com");
    for (let i = 0; i < 5; i++) {
      await login("admin@example.com", "WrongPassword1");
    }
    expect((await login("admin@example.com")).status).toBe(423);

    await requestReset("admin@example.com");
    await settle();
    await completeReset(tokenFrom(emailService.passwordResets[0]!.data.url));

    expect((await login("admin@example.com", NEW_PASSWORD)).status).toBe(200);
  });

  it("adds a password to a Telegram-only Account", async () => {
    await User.create({
      displayName: "Theo Telegram",
      email: "theo@example.com",
      telegramId: 424242,
      role: "STAFF",
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
      mustChangePassword: false,
      statusChangedAt: null,
      statusChangedBy: null,
      lastLoginAt: null,
    });
    expect((await login("theo@example.com", NEW_PASSWORD)).status).toBe(401);

    await requestReset("theo@example.com");
    await settle();
    await completeReset(tokenFrom(emailService.passwordResets[0]!.data.url));

    const signedIn = await login("theo@example.com", NEW_PASSWORD);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.data.telegramId).toBe(424242);
    expect(signedIn.body.data.hasPassword).toBe(true);
  });

  it("never writes the reset token or a password to any log output", async () => {
    const logged: string[] = [];
    const capture = (...args: unknown[]) => {
      logged.push(args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a))).join(" "));
    };
    vi.spyOn(console, "log").mockImplementation(capture);
    vi.spyOn(console, "info").mockImplementation(capture);
    vi.spyOn(console, "warn").mockImplementation(capture);
    vi.spyOn(console, "error").mockImplementation(capture);
    vi.spyOn(console, "debug").mockImplementation(capture);

    await register("admin@example.com");
    emailService.failNextSends(3);
    await requestReset("admin@example.com");
    await settle();
    await requestReset("admin@example.com");
    await settle();
    const token = tokenFrom(emailService.passwordResets[0]!.data.url);
    await checkReset(token);
    await completeReset(token);
    await completeReset(token);

    const output = logged.join("\n");
    expect(output).not.toContain(token);
    expect(output).not.toContain(NEW_PASSWORD);
    expect(output).not.toContain(PASSWORD);
  });
});
