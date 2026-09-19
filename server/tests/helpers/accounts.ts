import { randomUUID } from "node:crypto";

import type { Test } from "supertest";

import { signAccessToken } from "../../src/lib/jwt.js";
import { User, type UserAttrs, type UserDoc } from "../../src/models/user.model.js";
import { cookieHeader } from "../helpers.js";

/** Not a real bcrypt hash — enough to satisfy the Credential invariant without bcrypt's cost. */
const PLACEHOLDER_PASSWORD_HASH = "$2b$12$placeholderplaceholderplaceholderplaceholderplaceho";

let counter = 0;

/** Inserts an Account directly; defaults to an ACTIVE, verified STAFF with a password. */
export async function createAccount(overrides: Partial<UserAttrs> = {}): Promise<UserDoc> {
  counter += 1;
  return User.create({
    displayName: `Person ${counter}`,
    email: `person${counter}@example.com`,
    emailVerified: true,
    emailVerifiedAt: new Date(),
    passwordHash: PLACEHOLDER_PASSWORD_HASH,
    role: "STAFF",
    status: "ACTIVE",
    ...overrides,
  });
}

export interface TestSession {
  cookies: Record<string, string>;
}

/**
 * A signed-in session for `account`. Claims default to the Account's current state; pass
 * `claims` to forge stale ones (the guards must ignore them).
 */
export function sessionFor(
  account: UserDoc,
  claims: Partial<Pick<UserAttrs, "role" | "status" | "emailVerified" | "mustChangePassword">> = {},
): TestSession {
  const accessToken = signAccessToken({
    sub: account._id.toString(),
    role: account.role,
    status: account.status,
    emailVerified: account.emailVerified,
    mustChangePassword: account.mustChangePassword,
    jti: randomUUID(),
    ...claims,
  });
  return { cookies: { access_token: accessToken, csrf_token: "test-csrf-token" } };
}

/** Attaches a session's cookies and the matching CSRF header; no-op for a Guest. */
export function withSession(test: Test, session: TestSession | null): Test {
  if (!session) return test;
  return test
    .set("Cookie", cookieHeader(session.cookies))
    .set("X-CSRF-Token", session.cookies.csrf_token ?? "");
}
