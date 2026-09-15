import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import type { ErrorCode, LoginInput, RegisterInput, User } from "@inventory/shared";

/**
 * Generated from the /shared contract — the client's backend until VITE_API_MODE=live
 * (client/CLAUDE.md). In-memory only; no real cookies, tokens, or password hashing — this
 * exists so the UI can be built and clicked through without the real server running.
 */

interface StoredUser {
  user: User;
  password: string;
}

let currentUser: User | null = null;
let nextId = 1;
const usersByEmail = new Map<string, StoredUser>();

function errorBody(code: ErrorCode, message: string, details?: Record<string, unknown>) {
  return { error: { code, message, ...(details ? { details } : {}) } };
}

function setMockCsrfCookie(): void {
  if (typeof document !== "undefined") {
    document.cookie = "csrf_token=mock-csrf-token; path=/";
  }
}

function clearMockCsrfCookie(): void {
  if (typeof document !== "undefined") {
    document.cookie = "csrf_token=; path=/; max-age=0";
  }
}

function buildUser(displayName: string, email: string, isFirst: boolean): User {
  const now = new Date().toISOString();
  return {
    _id: String(nextId++),
    displayName,
    email,
    emailVerified: isFirst,
    emailVerifiedAt: isFirst ? now : null,
    hasPassword: true,
    role: isFirst ? "ADMIN" : "STAFF",
    status: isFirst ? "ACTIVE" : "PENDING",
    mustChangePassword: false,
    statusChangedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export const handlers: HttpHandler[] = [
  http.post("*/api/auth/register", async ({ request }) => {
    const body = (await request.json()) as RegisterInput;
    const email = body.email.trim().toLowerCase();

    if (usersByEmail.has(email)) {
      return HttpResponse.json(
        errorBody("DUPLICATE_EMAIL", "An account with this email already exists"),
        { status: 409 },
      );
    }

    const user = buildUser(body.displayName, email, usersByEmail.size === 0);
    usersByEmail.set(email, { user, password: body.password });
    currentUser = user;
    setMockCsrfCookie();

    return HttpResponse.json({ data: user }, { status: 201 });
  }),

  http.post("*/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as LoginInput;
    const email = body.email.trim().toLowerCase();
    const record = usersByEmail.get(email);

    if (!record || record.password !== body.password) {
      return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Invalid email or password"), {
        status: 401,
      });
    }

    currentUser = record.user;
    setMockCsrfCookie();
    return HttpResponse.json({ data: record.user });
  }),

  http.get("*/api/auth/me", () => {
    if (!currentUser) {
      return HttpResponse.json(errorBody("UNAUTHORIZED", "Authentication required"), {
        status: 401,
      });
    }
    return HttpResponse.json({ data: currentUser });
  }),

  http.post("*/api/auth/logout", () => {
    currentUser = null;
    clearMockCsrfCookie();
    return HttpResponse.json({ data: { loggedOut: true } });
  }),

  http.post("*/api/auth/refresh", () => {
    if (!currentUser) {
      return HttpResponse.json(errorBody("TOKEN_INVALID", "Invalid refresh token"), {
        status: 401,
      });
    }
    return HttpResponse.json({ data: { refreshed: true } });
  }),
];
