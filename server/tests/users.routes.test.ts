import bcrypt from "bcrypt";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { hashPassword } from "../src/lib/password.js";
import { LoginAttempt } from "../src/models/loginAttempt.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { VerificationToken } from "../src/models/verificationToken.model.js";
import {
  setEmailDispatchBaseDelayMs,
  waitForEmailDispatches,
} from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";
import { cookieHeader, parseCookies } from "./helpers.js";

const app = createApp();
const PASSWORD = "SecurePass42";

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

function patchUser(actor: UserDoc, target: UserDoc, body: Record<string, unknown>) {
  return withSession(request(app).patch(`/api/users/${target.id}`).send(body), sessionFor(actor));
}

async function login(email: string, password = PASSWORD): Promise<Record<string, string>> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return parseCookies(res.headers["set-cookie"] as unknown as string[]);
}

function refresh(cookies: Record<string, string>) {
  return request(app).post("/api/auth/refresh").set("Cookie", cookieHeader(cookies));
}

async function reload(account: UserDoc): Promise<UserDoc> {
  const fresh = await User.findById(account._id);
  if (!fresh) throw new Error("account vanished");
  return fresh;
}

describe("approval gate", () => {
  it("refuses to approve an unverified Account, even called directly", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const applicant = await createAccount({
      status: "PENDING",
      emailVerified: false,
      emailVerifiedAt: null,
    });

    const res = await patchUser(admin, applicant, { status: "ACTIVE" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect((await reload(applicant)).status).toBe("PENDING");
  });

  it("refuses to reinstate an unverified Account too", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const rejected = await createAccount({
      status: "REJECTED",
      emailVerified: false,
      emailVerifiedAt: null,
    });

    const res = await patchUser(admin, rejected, { status: "ACTIVE" });

    expect(res.status).toBe(403);
    expect((await reload(rejected)).status).toBe("REJECTED");
  });

  it("approves once the email is verified manually, recording who vouched", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const applicant = await createAccount({
      status: "PENDING",
      emailVerified: false,
      emailVerifiedAt: null,
    });

    const verify = await withSession(
      request(app).post(`/api/users/${applicant.id}/email/verify-manually`),
      sessionFor(admin),
    );
    expect(verify.status).toBe(200);
    expect(verify.body.data.emailVerified).toBe(true);
    expect((await reload(applicant)).emailVerifiedManuallyBy?.toString()).toBe(admin.id);

    const approve = await patchUser(admin, applicant, { status: "ACTIVE" });
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("ACTIVE");
  });

  it("never sends an Account back to PENDING", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const staff = await createAccount();

    const res = await patchUser(admin, staff, { status: "PENDING" });

    expect(res.status).toBe(403);
    expect((await reload(staff)).status).toBe("ACTIVE");
  });
});

describe("self-protection", () => {
  it("an admin can't reject themselves", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    await createAccount({ role: "ADMIN" });

    const res = await patchUser(admin, admin, { status: "REJECTED", statusReason: "oops" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect((await reload(admin)).status).toBe("ACTIVE");
  });

  it("an admin can't demote themselves, even with another admin around", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    await createAccount({ role: "ADMIN" });

    const res = await patchUser(admin, admin, { role: "STAFF" });

    expect(res.status).toBe(403);
    expect((await reload(admin)).role).toBe("ADMIN");
  });
});

describe("last active admin", () => {
  it("reverts a demotion that would leave no active admin (concurrent change)", async () => {
    const actor = await createAccount({ role: "ADMIN" });
    const target = await createAccount({ role: "ADMIN" });

    // Simulate the other admin demoting `actor` between our pre-check and our write: the
    // pre-check still sees `actor` as an active admin, but by the time we save, nobody else is.
    const realExists = User.exists.bind(User);
    const staleCheck = async (filter: Parameters<typeof User.exists>[0]) => {
      const result = await realExists(filter);
      await User.updateOne({ _id: actor._id }, { role: "STAFF" });
      return result;
    };
    vi.spyOn(User, "exists").mockImplementationOnce(
      (filter) => staleCheck(filter) as unknown as ReturnType<typeof User.exists>,
    );

    const res = await patchUser(actor, target, { role: "STAFF" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    const reverted = await reload(target);
    expect(reverted.role).toBe("ADMIN");
    expect(reverted.status).toBe("ACTIVE");
  });

  it("two admins demoting each other at once can't leave zero active admins", async () => {
    const a = await createAccount({ role: "ADMIN" });
    const b = await createAccount({ role: "ADMIN" });

    await Promise.all([patchUser(a, b, { role: "STAFF" }), patchUser(b, a, { role: "STAFF" })]);

    expect(await User.countDocuments({ role: "ADMIN", status: "ACTIVE" })).toBeGreaterThan(0);
  });

  it("rejecting another admin is fine while an active admin remains", async () => {
    const actor = await createAccount({ role: "ADMIN" });
    const other = await createAccount({ role: "ADMIN" });

    const res = await patchUser(actor, other, { status: "REJECTED" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("REJECTED");
  });
});

describe("rejection", () => {
  it("records the reason, when, and by whom", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const staff = await createAccount();
    const before = Date.now();

    const res = await patchUser(admin, staff, {
      status: "REJECTED",
      statusReason: "Left the company",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.statusReason).toBe("Left the company");
    const stored = await reload(staff);
    expect(stored.statusReason).toBe("Left the company");
    expect(stored.statusChangedBy?.toString()).toBe(admin.id);
    expect(stored.statusChangedAt?.getTime()).toBeGreaterThanOrEqual(before);
  });

  it("revokes every refresh token, so the next refresh fails; login shows the reason", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const staff = await createAccount({ passwordHash: await hashPassword(PASSWORD) });
    const laptop = await login(staff.email);
    const phone = await login(staff.email);

    const res = await patchUser(admin, staff, { status: "REJECTED", statusReason: "Revoked" });
    expect(res.status).toBe(200);

    expect(await RefreshToken.countDocuments({ user: staff._id, revokedAt: null })).toBe(0);
    for (const device of [laptop, phone]) {
      const refreshed = await refresh(device);
      expect(refreshed.status).toBe(401);
    }

    // Tokens are still issued to REJECTED Accounts; the Gate is what keeps them out.
    const again = await login(staff.email);
    const me = await request(app).get("/api/auth/me").set("Cookie", cookieHeader(again));
    expect(me.body.data.status).toBe("REJECTED");
    expect(me.body.data.statusReason).toBe("Revoked");
  });
});

describe("reinstatement", () => {
  it("restores the prior role and clears the reason", async () => {
    const actor = await createAccount({ role: "ADMIN" });
    const otherAdmin = await createAccount({ role: "ADMIN" });

    await patchUser(actor, otherAdmin, { status: "REJECTED", statusReason: "Suspended" });
    expect((await reload(otherAdmin)).role).toBe("ADMIN");

    const res = await patchUser(actor, otherAdmin, { status: "ACTIVE" });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe("ADMIN");
    expect(res.body.data.status).toBe("ACTIVE");
    expect(res.body.data.statusReason).toBeUndefined();
  });
});

describe("temporary password", () => {
  const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;

  it("returns it once, sets mustChangePassword, signs the Account out, and never logs it", async () => {
    const spies = CONSOLE_METHODS.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const admin = await createAccount({ role: "ADMIN" });
    const staff = await createAccount({ passwordHash: await hashPassword(PASSWORD) });
    const oldSession = await login(staff.email);

    const res = await withSession(
      request(app).post(`/api/users/${staff.id}/password/temp`),
      sessionFor(admin),
    );

    expect(res.status).toBe(200);
    const temporaryPassword = res.body.data.temporaryPassword as string;
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9]{16}$/);

    const stored = await reload(staff);
    expect(stored.mustChangePassword).toBe(true);
    expect(await bcrypt.compare(temporaryPassword, stored.passwordHash ?? "")).toBe(true);
    expect(JSON.stringify(stored.toObject())).not.toContain(temporaryPassword);
    expect((await refresh(oldSession)).status).toBe(401);

    // It works exactly once as a way in: the forced change doesn't need the current password.
    const tempSession = await login(staff.email, temporaryPassword);
    const change = await request(app)
      .post("/api/auth/password/change")
      .set("Cookie", cookieHeader(tempSession))
      .set("X-CSRF-Token", tempSession.csrf_token!)
      .send({ newPassword: "MyOwnPassword77" });
    expect(change.status).toBe(200);
    expect(change.body.data.mustChangePassword).toBe(false);

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(temporaryPassword);
      }
    }
  });

  it("adds a password Credential to a Telegram-only Account", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const telegramOnly = await createAccount({ passwordHash: undefined, telegramId: 777 });

    const res = await withSession(
      request(app).post(`/api/users/${telegramOnly.id}/password/temp`),
      sessionFor(admin),
    );

    expect(res.status).toBe(200);
    expect((await reload(telegramOnly)).passwordHash).toBeTruthy();
  });
});

describe("unlink Telegram", () => {
  it("refuses to remove an Account's last Credential", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const telegramOnly = await createAccount({ passwordHash: undefined, telegramId: 888 });

    const res = await withSession(
      request(app).delete(`/api/users/${telegramOnly.id}/credentials/telegram`),
      sessionFor(admin),
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("LAST_CREDENTIAL");
    expect((await reload(telegramOnly)).telegramId).toBe(888);
  });

  it("unlinks when a password remains", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const both = await createAccount({ telegramId: 999, telegramUsername: "both" });

    const res = await withSession(
      request(app).delete(`/api/users/${both.id}/credentials/telegram`),
      sessionFor(admin),
    );

    expect(res.status).toBe(200);
    expect(res.body.data.telegramId).toBeUndefined();
    expect((await reload(both)).telegramUsername).toBeUndefined();
  });

  it("never leaves an Account with no Credential when the owner removes the password at the same moment", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const both = await createAccount({ telegramId: 1001 });

    const results = await Promise.all([
      withSession(request(app).delete(`/api/users/${both.id}/credentials/telegram`), sessionFor(admin)),
      withSession(request(app).delete("/api/auth/credentials/password"), sessionFor(both)),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const fresh = await reload(both);
    expect(Boolean(fresh.passwordHash) || fresh.telegramId != null).toBe(true);
  });
});

describe("admin resend verification", () => {
  it("emails the target and shares the target's verification-email limit", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const applicant = await createAccount({
      status: "PENDING",
      emailVerified: false,
      emailVerifiedAt: null,
    });
    const resend = () =>
      withSession(
        request(app).post(`/api/users/${applicant.id}/email/verify/resend`),
        sessionFor(admin),
      );

    for (let i = 0; i < 3; i += 1) {
      expect((await resend()).status).toBe(200);
    }
    await waitForEmailDispatches();
    expect(emailService.emailVerifications.filter((m) => m.to === applicant.email)).toHaveLength(3);

    const fourth = await resend();
    expect(fourth.status).toBe(429);
    expect(fourth.body.error.code).toBe("RATE_LIMITED");
  });
});

describe("GET /users", () => {
  function listUsers(admin: UserDoc, query = "") {
    return withSession(request(app).get(`/api/users${query}`), sessionFor(admin));
  }

  it("puts PENDING Accounts first, then newest first", async () => {
    const admin = await createAccount({ role: "ADMIN", createdAt: new Date("2026-01-01") });
    await createAccount({ status: "PENDING", createdAt: new Date("2026-02-01"), displayName: "Old Pending" });
    await createAccount({ createdAt: new Date("2026-04-01"), displayName: "New Staff" });
    await createAccount({ status: "PENDING", createdAt: new Date("2026-03-01"), displayName: "New Pending" });

    const res = await listUsers(admin);

    expect(res.status).toBe(200);
    expect(res.body.data.users.map((u: { displayName: string }) => u.displayName)).toEqual([
      "New Pending",
      "Old Pending",
      "New Staff",
      admin.displayName,
    ]);
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("filters by status, role, verified and search", async () => {
    const admin = await createAccount({ role: "ADMIN", displayName: "Ada Admin" });
    await createAccount({ status: "REJECTED", displayName: "Rex Rejected" });
    await createAccount({
      status: "PENDING",
      emailVerified: false,
      emailVerifiedAt: null,
      displayName: "Una Unverified",
    });
    await createAccount({ displayName: "abc", telegramUsername: "tg_handle", telegramId: 1234 });

    const names = async (query: string) =>
      ((await listUsers(admin, query)).body.data.users as { displayName: string }[]).map(
        (u) => u.displayName,
      );

    expect(await names("?status=REJECTED")).toEqual(["Rex Rejected"]);
    expect(await names("?role=ADMIN")).toEqual(["Ada Admin"]);
    expect(await names("?verified=true")).not.toContain("Una Unverified");
    expect(await names("?search=TG_HAND")).toEqual(["abc"]);
    // The search term is literal text, not a regex.
    expect(await names("?search=a.c")).toEqual([]);
  });

  // Blocked on CONTRACT-CHANGES.md (2026-09-19): `z.coerce.boolean()` turns "false" into true.
  it.skip("?verified=false returns only unverified Accounts", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    await createAccount({ emailVerified: false, emailVerifiedAt: null, status: "PENDING", displayName: "Una" });

    const res = await listUsers(admin, "?verified=false");

    expect(res.body.data.users.map((u: { displayName: string }) => u.displayName)).toEqual(["Una"]);
  });
});
