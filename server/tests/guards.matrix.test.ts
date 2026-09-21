import { can, GATE_ERROR_CODES, type Permission } from "@inventory/shared";
import mongoose from "mongoose";
import request, { type Test } from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { RefreshToken } from "../src/models/refreshToken.model.js";
import { Settings } from "../src/models/settings.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { VerificationToken } from "../src/models/verificationToken.model.js";
import {
  setEmailDispatchBaseDelayMs,
  waitForEmailDispatches,
} from "../src/services/email/emailDispatch.js";
import { setEmailService } from "../src/services/email/index.js";
import { createAccount, sessionFor, withSession, type TestSession } from "./helpers/accounts.js";
import { CapturingEmailService } from "./helpers/capturingEmailService.js";

/*
 * Sub-PRD 02 §2: every guarded route × every kind of caller. Each case sets up its own Accounts,
 * so a route that mutates its target can't leak into the next case.
 */

const app = createApp();

type Persona =
  | "anonymous"
  | "unverified"
  | "mustChangePassword"
  | "pending"
  | "rejected"
  | "staff"
  | "admin";

const PERSONAS: Record<Exclude<Persona, "anonymous">, Parameters<typeof createAccount>[0]> = {
  unverified: { status: "PENDING", emailVerified: false, emailVerifiedAt: null },
  mustChangePassword: { mustChangePassword: true },
  pending: { status: "PENDING" },
  rejected: { status: "REJECTED", statusReason: "Not on the team" },
  staff: {},
  admin: { role: "ADMIN" },
};

/** An exact guard refusal, or "passes": the guards let it through to the handler. */
type Expected = { status: number; code: string } | "passes";

interface RouteCase {
  name: string;
  send: (target: UserDoc) => Test;
  /** The Permission the route demands, or null for a Gate-exit route (bare `requireAuth`). */
  permission: Permission | null;
}

const GUEST = { status: 401, code: "UNAUTHORIZED" } as const;

/** Gate-exit routes: any signed-in Account gets through, whatever its Gates. */
const SIGNED_IN: Record<Persona, Expected> = {
  anonymous: GUEST,
  unverified: "passes",
  mustChangePassword: "passes",
  pending: "passes",
  rejected: "passes",
  staff: "passes",
  admin: "passes",
};

const DENIED = { status: 403, code: "FORBIDDEN" } as const;

/** Gates refuse first, whatever the Permission; then the Role decides via the shared map. */
function authorizedExpectations(permission: Permission): Record<Persona, Expected> {
  return {
    anonymous: GUEST,
    unverified: { status: 403, code: "EMAIL_UNVERIFIED" },
    mustChangePassword: { status: 403, code: "PASSWORD_CHANGE_REQUIRED" },
    pending: { status: 403, code: "ACCOUNT_PENDING" },
    rejected: { status: 403, code: "ACCOUNT_REJECTED" },
    staff: can("STAFF", permission) ? "passes" : DENIED,
    admin: can("ADMIN", permission) ? "passes" : DENIED,
  };
}

function expectationsFor(route: RouteCase): Record<Persona, Expected> {
  return route.permission === null ? SIGNED_IN : authorizedExpectations(route.permission);
}

const ROUTES: RouteCase[] = [
  { name: "GET /auth/me", send: () => request(app).get("/api/auth/me"), permission: null },
  { name: "POST /auth/logout", send: () => request(app).post("/api/auth/logout"), permission: null },
  {
    name: "POST /auth/password/change",
    send: () => request(app).post("/api/auth/password/change").send({ newPassword: "BrandNewPass42" }),
    permission: null,
  },
  {
    name: "POST /auth/email/verify/resend",
    send: () => request(app).post("/api/auth/email/verify/resend"),
    permission: null,
  },
  {
    name: "PATCH /auth/email",
    send: () => request(app).patch("/api/auth/email").send({ email: "fresh@example.com" }),
    permission: null,
  },
  { name: "GET /users", send: () => request(app).get("/api/users"), permission: "users:manage" },
  {
    name: "PATCH /users/:id",
    send: (target) => request(app).patch(`/api/users/${target.id}`).send({ role: "STAFF" }),
    permission: "users:manage",
  },
  {
    name: "POST /users/:id/password/temp",
    send: (target) => request(app).post(`/api/users/${target.id}/password/temp`),
    permission: "users:credentials",
  },
  {
    name: "POST /users/:id/email/verify-manually",
    send: (target) => request(app).post(`/api/users/${target.id}/email/verify-manually`),
    permission: "users:credentials",
  },
  {
    name: "POST /users/:id/email/verify/resend",
    send: (target) => request(app).post(`/api/users/${target.id}/email/verify/resend`),
    permission: "users:credentials",
  },
  {
    name: "DELETE /users/:id/credentials/telegram",
    send: (target) => request(app).delete(`/api/users/${target.id}/credentials/telegram`),
    permission: "users:credentials",
  },
  { name: "GET /settings", send: () => request(app).get("/api/settings"), permission: "inventory:view" },
  {
    name: "PATCH /settings",
    send: () => request(app).patch("/api/settings").send({ lowStockThreshold: 7 }),
    permission: "settings:edit",
  },
  {
    name: "GET /dashboard/summary",
    send: () => request(app).get("/api/dashboard/summary?from=2026-01-01T00:00:00Z&to=2026-01-31T00:00:00Z"),
    permission: "inventory:view",
  },
  {
    name: "GET /dashboard/series",
    send: () => request(app).get("/api/dashboard/series?from=2026-01-01T00:00:00Z&to=2026-01-31T00:00:00Z"),
    permission: "inventory:view",
  },
  { name: "GET /dashboard/alerts", send: () => request(app).get("/api/dashboard/alerts"), permission: "inventory:view" },
];

/**
 * Refusals only a guard produces. FORBIDDEN is absent on purpose: handlers use it for business
 * rules too (e.g. changing a verified email). The all-2xx admin test below covers requirePermission.
 */
const GUARD_CODES = new Set<string>([
  "UNAUTHORIZED",
  "TOKEN_INVALID",
  "TOKEN_EXPIRED",
  ...GATE_ERROR_CODES,
]);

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
    VerificationToken.deleteMany({}),
    RateLimitHit.deleteMany({}),
    Settings.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function sessionAs(persona: Persona): Promise<TestSession | null> {
  if (persona === "anonymous") return null;
  return sessionFor(await createAccount(PERSONAS[persona]));
}

const CASES = ROUTES.flatMap((route) =>
  Object.entries(expectationsFor(route)).map(([persona, expected]) => ({
    route,
    persona: persona as Persona,
    expected,
  })),
);

describe("permissions matrix (sub-PRD 02 §2)", () => {
  it.each(CASES)("$route.name as $persona", async ({ route, persona, expected }) => {
    const session = await sessionAs(persona);
    // A second active admin plus a verified, password-holding, Telegram-linked target keep
    // every admin action on its success path.
    await createAccount({ role: "ADMIN" });
    const target = await createAccount({ telegramId: 424242, telegramUsername: "target" });

    const res = await withSession(route.send(target), session);

    if (expected === "passes") {
      expect(res.status, JSON.stringify(res.body)).toBeLessThan(500);
      expect(GUARD_CODES.has(res.body.error?.code as string), JSON.stringify(res.body)).toBe(false);
    } else {
      expect(res.status).toBe(expected.status);
      expect(res.body.error.code).toBe(expected.code);
    }
  });

  it("gives every route an admin is permitted a 2xx", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const permitted = ROUTES.filter((r) => r.permission !== null && can("ADMIN", r.permission));
    for (const route of permitted) {
      const target = await createAccount({ telegramId: Math.floor(Math.random() * 1e9) });
      const res = await withSession(route.send(target), sessionFor(admin));
      expect(res.status, `${route.name}: ${JSON.stringify(res.body)}`).toBe(200);
    }
  });
});

describe("guards read the Account, not the token's claims", () => {
  it("refuses a token that still says ADMIN after a demotion", async () => {
    const demoted = await createAccount({ role: "STAFF" });
    const res = await withSession(request(app).get("/api/users"), sessionFor(demoted, { role: "ADMIN" }));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("refuses a token that still says ACTIVE after a rejection", async () => {
    const rejected = await createAccount({ role: "ADMIN", status: "REJECTED" });
    const res = await withSession(
      request(app).get("/api/users"),
      sessionFor(rejected, { status: "ACTIVE" }),
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_REJECTED");
  });

  it("lets in an Account approved and promoted after its token was signed", async () => {
    const promoted = await createAccount({ role: "ADMIN" });
    const res = await withSession(
      request(app).get("/api/users"),
      sessionFor(promoted, { role: "STAFF", status: "PENDING", emailVerified: false }),
    );
    expect(res.status).toBe(200);
  });

  it("refuses a valid token whose Account no longer exists", async () => {
    const gone = await createAccount({ role: "ADMIN" });
    const session = sessionFor(gone);
    await User.deleteOne({ _id: gone._id });
    const res = await withSession(request(app).get("/api/auth/me"), session);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("TOKEN_INVALID");
  });
});
