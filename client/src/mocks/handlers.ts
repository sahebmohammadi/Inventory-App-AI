import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import type {
  ChangePasswordInput,
  CredentialMethod,
  DeviceSession,
  EmailVerifyInput,
  ErrorCode,
  LoginInput,
  PasswordResetCompleteInput,
  PasswordResetRequestInput,
  PatchEmailInput,
  ProfilePatchInput,
  RegisterInput,
  SetPasswordInput,
  TelegramCompleteInput,
  TelegramLinkConfirmInput,
  TelegramResendInput,
  TelegramVerifyInput,
  User,
} from "@inventory/shared";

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

/** The signed-in mock Account, for handlers kept in their own files. */
export function mockCurrentUser(): User | null {
  return currentUser;
}
let nextId = 1;
const usersByEmail = new Map<string, StoredUser>();

interface MockTelegramSession {
  sessionId: string;
  createdAt: number;
  expiresAt: number;
  status: "AWAITING_START" | "AWAITING_OTP" | "AWAITING_PROFILE" | "CONSUMED";
  prefillDisplayName?: string;
  /** Set on a link attempt from `/profile`: the email of the Account that started it. */
  linkForEmail?: string;
  attempts: number;
  resends: number;
  lastSentAt: number | null;
}

const telegramSessions = new Map<string, MockTelegramSession>();
let nextTelegramSessionId = 1;
const TELEGRAM_START_TTL_MS = 5 * 60 * 1000;
const TELEGRAM_OTP_TTL_MS = 2 * 60 * 1000;
const TELEGRAM_PROFILE_TTL_MS = 10 * 60 * 1000;
/** Time-to-code, mirroring the real bot delivering `/start <nonce>` (client/CLAUDE.md mocks). */
const TELEGRAM_AUTO_ADVANCE_MS = 3000;
const TELEGRAM_MAX_OTP_ATTEMPTS = 3;
const TELEGRAM_MAX_OTP_RESENDS = 3;
const TELEGRAM_RESEND_COOLDOWN_MS = 60 * 1000;
/** Known Telegram id — signs in immediately (auth PRD §4 step 4, case a). */
const TELEGRAM_MOCK_CODE = "000000";
/** Unrecognised Telegram id — advances to the profile step (auth PRD §4 step 4, case b). */
const TELEGRAM_MOCK_NEW_CODE = "424242";
/** Always "the right code, too late" — exercises the expired-code message without a 2-minute wait. */
const TELEGRAM_MOCK_EXPIRED_CODE = "555555";
/** Always over the per-IP verify limit — exercises the 429 wait-time message. */
const TELEGRAM_MOCK_RATE_LIMITED_CODE = "429429";
/** Signing in or registering with this email is always over the per-IP limit. */
export const MOCK_RATE_LIMITED_EMAIL = "rate.limited@example.com";
/** Mirrors the server's per-IP limit on starting Telegram Auth sessions (PRD §3.10). */
const TELEGRAM_SESSION_START_LIMIT = 10;
let telegramSessionStarts = 0;
const TELEGRAM_MOCK_PREFILL_NAME = "New Telegram Person";
const TELEGRAM_MOCK_NEW_TELEGRAM_ID = 555_000_222;
const TELEGRAM_MOCK_NEW_TELEGRAM_USERNAME = "new_mock_user";

interface MockTelegramLinkToken {
  email: string;
  telegramId: number;
  telegramUsername?: string;
  expiresAt: number;
  usedAt: number | null;
}

const telegramLinkTokens = new Map<string, MockTelegramLinkToken>();
let nextTelegramLinkTokenId = 1;
/** Mirrors the 30-minute TTL from auth PRD §3.7's token table. */
const TELEGRAM_LINK_TTL_MS = 30 * 60 * 1000;

interface MockEmailVerifyToken {
  email: string;
  expiresAt: number;
  usedAt: number | null;
}

const emailVerifyTokens = new Map<string, MockEmailVerifyToken>();
let nextEmailVerifyTokenId = 1;
/** Mirrors the 24-hour TTL from auth PRD §3.7's token table. */
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

/** Issues a verification token (invalidating older ones for the email) and returns its link. */
function issueEmailVerifyLink(email: string): string {
  for (const record of emailVerifyTokens.values()) {
    if (record.email === email && record.usedAt === null) record.usedAt = Date.now();
  }
  const token = `mock-email-verify-token-${nextEmailVerifyTokenId++}`;
  emailVerifyTokens.set(token, { email, expiresAt: Date.now() + EMAIL_VERIFY_TTL_MS, usedAt: null });
  return `${location.origin}/verify-email?token=${token}`;
}

interface MockPasswordResetToken {
  email: string;
  expiresAt: number;
  usedAt: number | null;
}

const passwordResetTokens = new Map<string, MockPasswordResetToken>();
let nextPasswordResetTokenId = 1;
/** Mirrors the 60-minute TTL from auth PRD §3.7's token table. */
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
/** Mirrors the server's per-email reset request limit: 3 per hour (PRD §3.10). */
const PASSWORD_RESET_EMAIL_LIMIT = 3;
const passwordResetRequestsByEmail = new Map<string, number>();

/**
 * Test-only seam: issues a reset link for `email` (invalidating older ones), standing in for the
 * email the server would send — the real request endpoint returns an empty 204.
 */
export function issueMockPasswordResetLink(email: string): string {
  for (const record of passwordResetTokens.values()) {
    if (record.email === email && record.usedAt === null) record.usedAt = Date.now();
  }
  const token = `mock-password-reset-${nextPasswordResetTokenId++}`;
  passwordResetTokens.set(token, {
    email,
    expiresAt: Date.now() + PASSWORD_RESET_TTL_MS,
    usedAt: null,
  });
  return `${location.origin}/reset-password?token=${token}`;
}

/** The TOKEN_INVALID / TOKEN_EXPIRED answer for an unusable reset token, or `undefined`. */
function unusablePasswordResetToken(record: MockPasswordResetToken | undefined) {
  if (!record || record.usedAt !== null) {
    return HttpResponse.json(errorBody("TOKEN_INVALID", "This reset link is invalid"), {
      status: 401,
    });
  }
  if (Date.now() > record.expiresAt) {
    return HttpResponse.json(errorBody("TOKEN_EXPIRED", "This reset link has expired"), {
      status: 401,
    });
  }
  return undefined;
}

/** Mirrors the server's shared resend / change-email limit: 3 per Account per hour (PRD §3.10). */
const VERIFICATION_EMAIL_LIMIT = 3;
const VERIFICATION_EMAIL_WINDOW_MS = 60 * 60 * 1000;
const verificationEmailWindows = new Map<string, { count: number; windowEndsAt: number }>();

/** Consumes one hit of the shared limit; returns the 429 response once over it. */
function consumeVerificationEmailLimit(userId: string): Response | undefined {
  const now = Date.now();
  const current = verificationEmailWindows.get(userId);
  const window =
    current && current.windowEndsAt > now
      ? { ...current, count: current.count + 1 }
      : { count: 1, windowEndsAt: now + VERIFICATION_EMAIL_WINDOW_MS };
  verificationEmailWindows.set(userId, window);
  if (window.count > VERIFICATION_EMAIL_LIMIT) {
    return rateLimitedResponse(Math.ceil((window.windowEndsAt - now) / 1000));
  }
  return undefined;
}

function unauthorizedResponse() {
  return HttpResponse.json(errorBody("UNAUTHORIZED", "Authentication required"), { status: 401 });
}

function buildTelegramUser(): User {
  const now = new Date().toISOString();
  return {
    _id: "telegram-mock-user",
    displayName: "Telegram User",
    email: "telegram.user@example.com",
    emailVerified: true,
    emailVerifiedAt: now,
    hasPassword: false,
    telegramId: 555_000_111,
    telegramUsername: "mock_telegram_user",
    role: "STAFF",
    status: "ACTIVE",
    mustChangePassword: false,
    statusChangedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function errorBody(code: ErrorCode, message: string, details?: Record<string, unknown>) {
  return { error: { code, message, ...(details ? { details } : {}) } };
}

/** A per-IP `429 RATE_LIMITED`, shaped like the server's: `retryAfter` in details and header. */
export function rateLimitedResponse(retryAfterSeconds: number) {
  return HttpResponse.json(
    errorBody("RATE_LIMITED", "Too many attempts. Please try again later.", {
      retryAfter: retryAfterSeconds,
    }),
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

function telegramStatusPayload(session: MockTelegramSession) {
  return {
    status: session.status,
    expiresAt: new Date(session.expiresAt).toISOString(),
    attemptsLeft: Math.max(0, TELEGRAM_MAX_OTP_ATTEMPTS - session.attempts),
    resendsLeft: Math.max(0, TELEGRAM_MAX_OTP_RESENDS - session.resends),
    resendAvailableAt: session.lastSentAt
      ? new Date(session.lastSentAt + TELEGRAM_RESEND_COOLDOWN_MS).toISOString()
      : null,
    ...(session.status === "AWAITING_PROFILE"
      ? { prefill: { displayName: session.prefillDisplayName ?? "" } }
      : {}),
  };
}

/** The Telegram account a mock link attempt attaches. */
export const MOCK_LINKED_TELEGRAM = { telegramId: 555_000_333, telegramUsername: "linked_mock_user" };

const DEFAULT_DEVICE_SESSIONS: DeviceSession[] = [
  {
    id: "mock-device-this",
    signedInAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    lastActiveAt: new Date().toISOString(),
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    ip: "203.0.113.10",
    current: true,
  },
  {
    id: "mock-device-phone",
    signedInAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    lastActiveAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
    ip: "198.51.100.7",
    current: false,
  },
];
let deviceSessions: DeviceSession[] = [...DEFAULT_DEVICE_SESSIONS];
let failDeviceSessions = false;

/** Test-only seam: replaces the signed-in Account's Device sessions, or makes the list fail. */
export function setMockDeviceSessions(sessions: DeviceSession[] | "error"): void {
  failDeviceSessions = sessions === "error";
  deviceSessions = sessions === "error" ? [] : sessions;
}

/** Writes a change to the signed-in Account through to the store, like a server save. */
function saveCurrentUser(changes: Partial<User>, password?: string): User {
  const stored = usersByEmail.get(currentUser!.email)!;
  currentUser = { ...currentUser!, ...changes, updatedAt: new Date().toISOString() };
  usersByEmail.set(currentUser.email, { user: currentUser, password: password ?? stored.password });
  return currentUser;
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

/**
 * Test-only seam: seeds an Account directly into the mock's in-memory store, without a round
 * trip through register/login, so component tests can set up "an Account with no Linked
 * Telegram", "a pending Account", or "a Telegram-only Account" in one call. `signedIn` makes it
 * the current session, as if it had just signed in.
 */
export function seedMockAccount(input: {
  displayName: string;
  email: string;
  telegramId?: number;
  telegramUsername?: string;
  password?: string;
  hasPassword?: boolean;
  role?: User["role"];
  status?: User["status"];
  statusReason?: string;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  signedIn?: boolean;
}): User {
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const hasPassword = input.hasPassword ?? true;
  const user: User = {
    _id: String(nextId++),
    displayName: input.displayName,
    email,
    emailVerified: input.emailVerified ?? true,
    emailVerifiedAt: (input.emailVerified ?? true) ? now : null,
    hasPassword,
    telegramId: input.telegramId,
    telegramUsername: input.telegramUsername,
    role: input.role ?? "STAFF",
    status: input.status ?? "ACTIVE",
    ...(input.statusReason ? { statusReason: input.statusReason } : {}),
    mustChangePassword: input.mustChangePassword ?? false,
    statusChangedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  usersByEmail.set(email, { user, password: hasPassword ? (input.password ?? "mock-password") : "" });
  if (input.signedIn) {
    currentUser = user;
    setMockCsrfCookie();
  }
  return user;
}

/** Every seeded Account, for handlers kept in their own files (`/users` lists these). */
export function mockAllUsers(): User[] {
  return [...usersByEmail.values()].map((stored) => stored.user);
}

/**
 * Writes a change to any Account through to the store — the admin equivalent of
 * `saveCurrentUser`, which only ever touches the signed-in one. Keeps `currentUser` in step
 * when an admin acts on their own row.
 */
export function mockSaveUser(id: string, changes: Partial<User>): User | undefined {
  const stored = [...usersByEmail.values()].find((entry) => entry.user._id === id);
  if (!stored) return undefined;
  const user: User = { ...stored.user, ...changes, updatedAt: new Date().toISOString() };
  usersByEmail.set(user.email, { ...stored, user });
  if (currentUser?._id === id) currentUser = user;
  return user;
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

    if (email === MOCK_RATE_LIMITED_EMAIL) {
      return rateLimitedResponse(60 * 60);
    }
    if (usersByEmail.has(email)) {
      return HttpResponse.json(
        errorBody("DUPLICATE_EMAIL", "An account with this email already exists"),
        { status: 409 },
      );
    }

    const isFirst = usersByEmail.size === 0;
    const user = buildUser(body.displayName, email, isFirst);
    usersByEmail.set(email, { user, password: body.password });
    currentUser = user;
    setMockCsrfCookie();

    const devMailUrl = isFirst ? undefined : issueEmailVerifyLink(email);
    return HttpResponse.json({ data: { user, ...(devMailUrl ? { devMailUrl } : {}) } }, { status: 201 });
  }),

  http.post("*/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as LoginInput;
    const email = body.email.trim().toLowerCase();
    if (email === MOCK_RATE_LIMITED_EMAIL) {
      return rateLimitedResponse(15 * 60);
    }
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

  http.post("*/api/auth/password/change", async ({ request }) => {
    if (!currentUser) return unauthorizedResponse();
    const body = (await request.json()) as ChangePasswordInput;
    const stored = usersByEmail.get(currentUser.email)!;

    // Mirrors the server: the current password is only skipped for a forced change.
    if (
      !currentUser.mustChangePassword &&
      (!currentUser.hasPassword || stored.password !== body.currentPassword)
    ) {
      return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Current password is incorrect"), {
        status: 401,
      });
    }

    currentUser = {
      ...currentUser,
      hasPassword: true,
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    };
    usersByEmail.set(currentUser.email, { user: currentUser, password: body.newPassword });
    return HttpResponse.json({ data: currentUser });
  }),

  http.post("*/api/auth/refresh", () => {
    if (!currentUser) {
      return HttpResponse.json(errorBody("TOKEN_INVALID", "Invalid refresh token"), {
        status: 401,
      });
    }
    return HttpResponse.json({ data: { refreshed: true } });
  }),

  http.post("*/api/auth/telegram/session", () => {
    if (++telegramSessionStarts > TELEGRAM_SESSION_START_LIMIT) {
      return rateLimitedResponse(15 * 60);
    }
    const sessionId = `mock-telegram-session-${nextTelegramSessionId++}`;
    const now = Date.now();
    telegramSessions.set(sessionId, {
      sessionId,
      createdAt: now,
      expiresAt: now + TELEGRAM_START_TTL_MS,
      status: "AWAITING_START",
      attempts: 0,
      resends: 0,
      lastSentAt: null,
    });

    return HttpResponse.json({
      data: {
        sessionId,
        deepLink: `https://t.me/mock_inventory_bot?start=${sessionId}`,
        expiresAt: new Date(now + TELEGRAM_START_TTL_MS).toISOString(),
      },
    });
  }),

  http.get("*/api/auth/telegram/session/:id", ({ params }) => {
    const session = telegramSessions.get(String(params.id));
    if (!session) {
      return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
        status: 401,
      });
    }

    if (
      session.status === "AWAITING_START" &&
      Date.now() - session.createdAt >= TELEGRAM_AUTO_ADVANCE_MS
    ) {
      session.status = "AWAITING_OTP";
      session.expiresAt = Date.now() + TELEGRAM_OTP_TTL_MS;
      session.lastSentAt = Date.now();
    }

    if (Date.now() > session.expiresAt) {
      telegramSessions.delete(session.sessionId);
      return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
        status: 401,
      });
    }

    return HttpResponse.json({ data: telegramStatusPayload(session) });
  }),

  http.post("*/api/auth/telegram/verify", async ({ request }) => {
    const body = (await request.json()) as TelegramVerifyInput;
    // The server's per-IP limit runs before any session lookup.
    if (body.code === TELEGRAM_MOCK_RATE_LIMITED_CODE) {
      return rateLimitedResponse(15 * 60);
    }
    const session = telegramSessions.get(body.sessionId);

    if (!session || Date.now() > session.expiresAt) {
      return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
        status: 401,
      });
    }

    if (session.status !== "AWAITING_OTP") {
      return HttpResponse.json(errorBody("OTP_INVALID", "Incorrect code"), { status: 401 });
    }

    if (session.linkForEmail) {
      // Mirrors the server: only the Account that started a link attempt can finish it.
      if (currentUser?.email !== session.linkForEmail) {
        return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
          status: 401,
        });
      }
      if (body.code === TELEGRAM_MOCK_CODE) {
        session.status = "CONSUMED";
        const user = saveCurrentUser(MOCK_LINKED_TELEGRAM);
        return HttpResponse.json({ data: { status: "CONSUMED", user } });
      }
    }

    if (body.code === TELEGRAM_MOCK_CODE) {
      session.status = "CONSUMED";
      const user = buildTelegramUser();
      currentUser = user;
      setMockCsrfCookie();
      return HttpResponse.json({ data: { status: "CONSUMED", user } });
    }

    if (body.code === TELEGRAM_MOCK_NEW_CODE) {
      session.status = "AWAITING_PROFILE";
      session.expiresAt = Date.now() + TELEGRAM_PROFILE_TTL_MS;
      session.prefillDisplayName = TELEGRAM_MOCK_PREFILL_NAME;
      return HttpResponse.json({
        data: { status: "AWAITING_PROFILE", prefill: { displayName: TELEGRAM_MOCK_PREFILL_NAME } },
      });
    }

    if (body.code === TELEGRAM_MOCK_EXPIRED_CODE) {
      return HttpResponse.json(errorBody("OTP_EXPIRED", "This code has expired"), { status: 401 });
    }

    session.attempts += 1;
    const attemptsLeft = Math.max(0, TELEGRAM_MAX_OTP_ATTEMPTS - session.attempts);
    if (session.attempts >= TELEGRAM_MAX_OTP_ATTEMPTS) {
      telegramSessions.delete(session.sessionId);
    }
    return HttpResponse.json(errorBody("OTP_INVALID", "Incorrect code", { attemptsLeft }), {
      status: 401,
    });
  }),

  http.post("*/api/auth/telegram/resend", async ({ request }) => {
    const body = (await request.json()) as TelegramResendInput;
    const session = telegramSessions.get(body.sessionId);

    if (!session || session.status !== "AWAITING_OTP" || Date.now() > session.expiresAt) {
      return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
        status: 401,
      });
    }

    if (session.resends >= TELEGRAM_MAX_OTP_RESENDS) {
      return HttpResponse.json(
        errorBody("RATE_LIMITED", "No more codes can be requested for this sign-in attempt"),
        { status: 429 },
      );
    }

    if (session.lastSentAt) {
      const availableAt = session.lastSentAt + TELEGRAM_RESEND_COOLDOWN_MS;
      if (availableAt > Date.now()) {
        return HttpResponse.json(
          errorBody("RATE_LIMITED", "Please wait before requesting a new code", {
            retryAfter: Math.ceil((availableAt - Date.now()) / 1000),
          }),
          { status: 429 },
        );
      }
    }

    session.resends += 1;
    session.lastSentAt = Date.now();
    session.expiresAt = Date.now() + TELEGRAM_OTP_TTL_MS;

    return HttpResponse.json({ data: telegramStatusPayload(session) });
  }),

  http.post("*/api/auth/telegram/complete", async ({ request }) => {
    const body = (await request.json()) as TelegramCompleteInput;
    const session = telegramSessions.get(body.sessionId);

    if (!session || session.status !== "AWAITING_PROFILE" || Date.now() > session.expiresAt) {
      return HttpResponse.json(errorBody("SESSION_EXPIRED", "This sign-in attempt has expired"), {
        status: 401,
      });
    }

    const email = body.email.trim().toLowerCase();
    const existing = usersByEmail.get(email);

    if (existing) {
      if (existing.user.telegramId != null) {
        return HttpResponse.json(
          errorBody(
            "TELEGRAM_ALREADY_LINKED",
            "This account already has a linked Telegram account",
          ),
          { status: 409 },
        );
      }

      const token = `mock-telegram-link-token-${nextTelegramLinkTokenId++}`;
      const now = Date.now();
      telegramLinkTokens.set(token, {
        email,
        telegramId: TELEGRAM_MOCK_NEW_TELEGRAM_ID,
        telegramUsername: TELEGRAM_MOCK_NEW_TELEGRAM_USERNAME,
        expiresAt: now + TELEGRAM_LINK_TTL_MS,
        usedAt: null,
      });
      session.status = "CONSUMED";

      return HttpResponse.json({
        data: {
          status: "AWAITING_EMAIL_CONFIRM",
          devMailUrl: `${location.origin}/link-telegram?token=${token}`,
        },
      });
    }

    const isFirst = usersByEmail.size === 0;
    const now = new Date().toISOString();
    const user: User = {
      _id: String(nextId++),
      displayName: body.displayName,
      email,
      emailVerified: isFirst,
      emailVerifiedAt: isFirst ? now : null,
      hasPassword: false,
      telegramId: TELEGRAM_MOCK_NEW_TELEGRAM_ID,
      telegramUsername: TELEGRAM_MOCK_NEW_TELEGRAM_USERNAME,
      role: isFirst ? "ADMIN" : "STAFF",
      status: isFirst ? "ACTIVE" : "PENDING",
      mustChangePassword: false,
      statusChangedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(email, { user, password: "" });
    session.status = "CONSUMED";
    currentUser = user;
    setMockCsrfCookie();

    return HttpResponse.json({ data: { status: "CONSUMED", user } });
  }),

  http.post("*/api/auth/password/reset/request", async ({ request }) => {
    const body = (await request.json()) as PasswordResetRequestInput;
    const email = body.email.trim().toLowerCase();
    if (email === MOCK_RATE_LIMITED_EMAIL) {
      return rateLimitedResponse(60 * 60);
    }
    // Counted before any lookup, so unknown emails spend the same budget.
    const count = (passwordResetRequestsByEmail.get(email) ?? 0) + 1;
    passwordResetRequestsByEmail.set(email, count);
    if (count > PASSWORD_RESET_EMAIL_LIMIT) {
      return rateLimitedResponse(60 * 60);
    }

    const stored = usersByEmail.get(email);
    if (stored?.user.emailVerified) {
      issueMockPasswordResetLink(email);
    } else if (stored) {
      issueEmailVerifyLink(email);
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/auth/password/reset/check", ({ request }) => {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const unusable = unusablePasswordResetToken(passwordResetTokens.get(token));
    if (unusable) return unusable;
    return HttpResponse.json({ data: { valid: true } });
  }),

  http.post("*/api/auth/password/reset/complete", async ({ request }) => {
    const body = (await request.json()) as PasswordResetCompleteInput;
    const record = passwordResetTokens.get(body.token);
    const unusable = unusablePasswordResetToken(record);
    if (unusable || !record) return unusable;

    record.usedAt = Date.now();
    const stored = usersByEmail.get(record.email);
    if (stored) {
      stored.user = {
        ...stored.user,
        hasPassword: true,
        mustChangePassword: false,
        updatedAt: new Date().toISOString(),
      };
      stored.password = body.newPassword;
    }
    // Every Device session is revoked, including this browser's.
    currentUser = null;
    clearMockCsrfCookie();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/auth/email/verify", async ({ request }) => {
    const body = (await request.json()) as EmailVerifyInput;
    const record = emailVerifyTokens.get(body.token);

    if (!record || record.usedAt !== null) {
      return HttpResponse.json(errorBody("TOKEN_INVALID", "This verification link is invalid"), {
        status: 401,
      });
    }
    if (Date.now() > record.expiresAt) {
      return HttpResponse.json(errorBody("TOKEN_EXPIRED", "This verification link has expired"), {
        status: 401,
      });
    }

    record.usedAt = Date.now();
    const stored = usersByEmail.get(record.email);
    if (stored && !stored.user.emailVerified) {
      const verifiedUser = { ...stored.user, emailVerified: true, emailVerifiedAt: new Date().toISOString() };
      if (currentUser?._id === stored.user._id) currentUser = verifiedUser;
      stored.user = verifiedUser;
    }

    return HttpResponse.json({ data: { verified: true } });
  }),

  http.post("*/api/auth/email/verify/resend", () => {
    if (!currentUser) return unauthorizedResponse();
    const limited = consumeVerificationEmailLimit(currentUser._id);
    if (limited) return limited;
    if (currentUser.emailVerified) return HttpResponse.json({ data: {} });

    return HttpResponse.json({ data: { devMailUrl: issueEmailVerifyLink(currentUser.email) } });
  }),

  http.patch("*/api/auth/email", async ({ request }) => {
    if (!currentUser) return unauthorizedResponse();
    const limited = consumeVerificationEmailLimit(currentUser._id);
    if (limited) return limited;
    if (currentUser.emailVerified) {
      return HttpResponse.json(errorBody("FORBIDDEN", "A verified email can't be changed here"), {
        status: 403,
      });
    }

    const body = (await request.json()) as PatchEmailInput;
    const email = body.email.trim().toLowerCase();
    if (email !== currentUser.email) {
      if (usersByEmail.has(email)) {
        return HttpResponse.json(
          errorBody("DUPLICATE_EMAIL", "An account with this email already exists"),
          { status: 409 },
        );
      }
      // Links sent to the old address stop working, like the server's superseded tokens.
      for (const record of emailVerifyTokens.values()) {
        if (record.email === currentUser.email && record.usedAt === null) record.usedAt = Date.now();
      }
      const stored = usersByEmail.get(currentUser.email)!;
      usersByEmail.delete(currentUser.email);
      currentUser = { ...currentUser, email, updatedAt: new Date().toISOString() };
      usersByEmail.set(email, { ...stored, user: currentUser });
    }

    const devMailUrl = issueEmailVerifyLink(email);
    return HttpResponse.json({ data: { user: currentUser, devMailUrl } });
  }),

  http.post("*/api/auth/telegram/link/confirm", async ({ request }) => {
    const body = (await request.json()) as TelegramLinkConfirmInput;
    const record = telegramLinkTokens.get(body.token);

    if (!record || record.usedAt !== null) {
      return HttpResponse.json(errorBody("TOKEN_INVALID", "This confirmation link is invalid"), {
        status: 401,
      });
    }

    if (Date.now() > record.expiresAt) {
      return HttpResponse.json(errorBody("TOKEN_EXPIRED", "This confirmation link has expired"), {
        status: 401,
      });
    }

    const stored = usersByEmail.get(record.email);
    if (!stored) {
      return HttpResponse.json(errorBody("TOKEN_INVALID", "This confirmation link is invalid"), {
        status: 401,
      });
    }

    if (stored.user.telegramId != null) {
      return HttpResponse.json(
        errorBody("TELEGRAM_ALREADY_LINKED", "This account already has a linked Telegram account"),
        { status: 409 },
      );
    }

    const claimedByAnother = [...usersByEmail.values()].some(
      (candidate) =>
        candidate.user.telegramId === record.telegramId && candidate.user.email !== record.email,
    );
    if (claimedByAnother) {
      return HttpResponse.json(
        errorBody("TELEGRAM_ALREADY_LINKED", "This Telegram account is already linked elsewhere"),
        { status: 409 },
      );
    }

    record.usedAt = Date.now();
    stored.user = {
      ...stored.user,
      telegramId: record.telegramId,
      telegramUsername: record.telegramUsername,
    };
    usersByEmail.set(record.email, stored);

    return HttpResponse.json({ data: { linked: true } });
  }),

  http.post("*/api/auth/telegram/link/session", () => {
    if (!currentUser) return unauthorizedResponse();
    if (currentUser.telegramId != null) {
      return HttpResponse.json(
        errorBody("TELEGRAM_ALREADY_LINKED", "This account already has a Linked Telegram"),
        { status: 409 },
      );
    }
    for (const [id, session] of telegramSessions) {
      if (session.linkForEmail === currentUser.email && session.status !== "CONSUMED") {
        telegramSessions.delete(id);
      }
    }
    const sessionId = `mock-telegram-link-${nextTelegramSessionId++}`;
    const now = Date.now();
    telegramSessions.set(sessionId, {
      sessionId,
      createdAt: now,
      expiresAt: now + TELEGRAM_START_TTL_MS,
      status: "AWAITING_START",
      linkForEmail: currentUser.email,
      attempts: 0,
      resends: 0,
      lastSentAt: null,
    });
    return HttpResponse.json({
      data: {
        sessionId,
        deepLink: `https://t.me/mock_inventory_bot?start=${sessionId}`,
        expiresAt: new Date(now + TELEGRAM_START_TTL_MS).toISOString(),
      },
    });
  }),

  http.get("*/api/auth/sessions", () => {
    if (!currentUser) return unauthorizedResponse();
    if (failDeviceSessions) {
      return HttpResponse.json(errorBody("NOT_FOUND", "Could not load sessions"), { status: 404 });
    }
    return HttpResponse.json({ data: { sessions: deviceSessions } });
  }),

  http.post("*/api/auth/logout-all", () => {
    if (!currentUser) return unauthorizedResponse();
    currentUser = null;
    deviceSessions = [];
    clearMockCsrfCookie();
    return new HttpResponse(null, { status: 204 });
  }),

  http.patch("*/api/auth/profile", async ({ request }) => {
    if (!currentUser) return unauthorizedResponse();
    const body = (await request.json()) as ProfilePatchInput;
    return HttpResponse.json({ data: saveCurrentUser({ displayName: body.displayName }) });
  }),

  http.post("*/api/auth/password/set", async ({ request }) => {
    if (!currentUser) return unauthorizedResponse();
    if (currentUser.hasPassword) {
      return HttpResponse.json(
        errorBody("PASSWORD_ALREADY_SET", "This account already has a password"),
        { status: 409 },
      );
    }
    const body = (await request.json()) as SetPasswordInput;
    return HttpResponse.json({ data: saveCurrentUser({ hasPassword: true }, body.password) });
  }),

  http.delete("*/api/auth/credentials/:method", ({ params }) => {
    if (!currentUser) return unauthorizedResponse();
    const method = params.method as CredentialMethod;
    const holdsPassword = currentUser.hasPassword;
    const holdsTelegram = currentUser.telegramId != null;
    const held = method === "password" ? holdsPassword : holdsTelegram;
    const othersRemain = method === "password" ? holdsTelegram : holdsPassword;

    if (held && !othersRemain) {
      return HttpResponse.json(errorBody("LAST_CREDENTIAL", "This is your only way to sign in"), {
        status: 409,
      });
    }
    if (!held) return HttpResponse.json({ data: currentUser });
    const user =
      method === "password"
        ? saveCurrentUser({ hasPassword: false }, "")
        : saveCurrentUser({ telegramId: undefined, telegramUsername: undefined });
    return HttpResponse.json({ data: user });
  }),
];

/** Clears in-memory mock state between tests — `server.resetHandlers()` alone doesn't. */
export function resetMockState(): void {
  currentUser = null;
  nextId = 1;
  usersByEmail.clear();
  telegramSessions.clear();
  nextTelegramSessionId = 1;
  telegramSessionStarts = 0;
  telegramLinkTokens.clear();
  nextTelegramLinkTokenId = 1;
  emailVerifyTokens.clear();
  nextEmailVerifyTokenId = 1;
  verificationEmailWindows.clear();
  passwordResetTokens.clear();
  nextPasswordResetTokenId = 1;
  passwordResetRequestsByEmail.clear();
  deviceSessions = [...DEFAULT_DEVICE_SESSIONS];
  failDeviceSessions = false;
  clearMockCsrfCookie();
}
