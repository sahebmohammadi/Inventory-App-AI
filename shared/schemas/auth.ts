import { z } from "zod";
import { displayNameSchema, emailSchema, passwordSchema } from "./common";

export const roleSchema = z.enum(["ADMIN", "STAFF"]);
export const accountStatusSchema = z.enum(["PENDING", "ACTIVE", "REJECTED"]);
export const credentialMethodSchema = z.enum(["password", "telegram"]);

export const registerSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

/**
 * `currentPassword` is required unless the account has `mustChangePassword: true` —
 * that's a runtime/account-state check, not something a static schema can express, so the
 * service layer enforces it.
 */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: passwordSchema,
});

export const setPasswordSchema = z.object({
  password: passwordSchema,
});

export const telegramVerifySchema = z.object({
  sessionId: z.string().min(1),
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits"),
});

export const telegramCompleteSchema = z.object({
  sessionId: z.string().min(1),
  displayName: displayNameSchema,
  email: emailSchema,
});

export const telegramResendSchema = z.object({
  sessionId: z.string().min(1),
});

export const telegramLinkConfirmSchema = z.object({
  token: z.string().min(1),
});

export const emailVerifySchema = z.object({
  token: z.string().min(1),
});

export const patchEmailSchema = z.object({
  email: emailSchema,
});

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export const passwordResetCheckQuerySchema = z.object({
  token: z.string().min(1),
});

export const passwordResetCompleteSchema = z.object({
  token: z.string().min(1),
  newPassword: passwordSchema,
});

export const profilePatchSchema = z.object({
  displayName: displayNameSchema,
});

/** Shape returned by GET /auth/me and embedded in list views — never includes passwordHash. */
export const userEntitySchema = z.object({
  _id: z.string(),
  displayName: displayNameSchema,
  email: emailSchema,
  emailVerified: z.boolean(),
  emailVerifiedAt: z.string().datetime().nullable(),
  hasPassword: z.boolean(),
  telegramId: z.number().optional(),
  telegramUsername: z.string().optional(),
  role: roleSchema,
  status: accountStatusSchema,
  mustChangePassword: z.boolean(),
  statusReason: z.string().max(300).optional(),
  statusChangedAt: z.string().datetime().nullable(),
  lastLoginAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const authSessionStatusSchema = z.enum([
  "AWAITING_START",
  "AWAITING_OTP",
  "AWAITING_PROFILE",
  "AWAITING_EMAIL_CONFIRM",
  "CONSUMED",
]);

export const telegramPrefillSchema = z.object({
  displayName: z.string(),
});

/** POST /auth/telegram/session */
export const telegramSessionStartResponseSchema = z.object({
  sessionId: z.string(),
  deepLink: z.string().url(),
  expiresAt: z.string().datetime(),
});

/**
 * GET /auth/telegram/session/:id. `resendsLeft` and `resendAvailableAt` are additive to the
 * PRD's `{ status, expiresAt, attemptsLeft, prefill? }`: they let the client render the 60s
 * resend countdown from server truth instead of a local timer that drifts across reloads.
 */
export const telegramSessionStatusResponseSchema = z.object({
  status: authSessionStatusSchema,
  expiresAt: z.string().datetime(),
  attemptsLeft: z.number().int().min(0),
  resendsLeft: z.number().int().min(0),
  resendAvailableAt: z.string().datetime().nullable(),
  prefill: telegramPrefillSchema.optional(),
});

/** POST /auth/telegram/verify — case (a) signs in; case (b) continues to the profile step. */
export const telegramVerifyResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("CONSUMED"), user: userEntitySchema }),
  z.object({ status: z.literal("AWAITING_PROFILE"), prefill: telegramPrefillSchema }),
]);

/**
 * POST /auth/telegram/complete — case (i) signs in; case (ii) waits on the emailed link.
 * `devMailUrl` is present only when MAIL_DRIVER=console outside production (PRD Assumption 5).
 * Case (iii) is the 409 TELEGRAM_ALREADY_LINKED error envelope, not a union member.
 */
export const telegramCompleteResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("CONSUMED"), user: userEntitySchema }),
  z.object({
    status: z.literal("AWAITING_EMAIL_CONFIRM"),
    devMailUrl: z.string().url().optional(),
  }),
]);

/** POST /auth/telegram/link/confirm — attaches Telegram only; issues no tokens. */
export const telegramLinkConfirmResponseSchema = z.object({
  linked: z.literal(true),
});

/**
 * `devMailUrl` is present only when MAIL_DRIVER=console outside production (PRD Assumption 5),
 * and only on responses that already carry a body. Reset request never carries it.
 */
const devMailUrlSchema = z.string().url().optional();

/** POST /auth/register — the first Account in an empty system is sent no email. */
export const registerResponseSchema = z.object({
  user: userEntitySchema,
  devMailUrl: devMailUrlSchema,
});

/**
 * POST /auth/email/verify/resend. An already-verified Account gets `{}`, so the answer stays
 * generic.
 */
export const emailVerifyResendResponseSchema = z.object({
  devMailUrl: devMailUrlSchema,
});

/** PATCH /auth/email — unverified Accounts only; verified is 403 FORBIDDEN, taken is 409 DUPLICATE_EMAIL. */
export const patchEmailResponseSchema = z.object({
  user: userEntitySchema,
  devMailUrl: devMailUrlSchema,
});

/** POST /auth/email/verify — public; never returns the user. */
export const emailVerifyResponseSchema = z.object({
  verified: z.literal(true),
});

/**
 * GET /auth/password/reset/check — does not consume the token. Invalid or expired tokens are
 * the TOKEN_INVALID / TOKEN_EXPIRED error envelopes, not a union member.
 * POST /auth/password/reset/request and /complete are empty 204s and have no schema.
 */
export const passwordResetCheckResponseSchema = z.object({
  valid: z.literal(true),
});

/**
 * One Device session = one refresh-token family (one sign-in; survives rotation).
 * `signedInAt` is the family's first token; `lastActiveAt`, `userAgent` and `ip` come from its
 * latest. `current` marks the family the caller's own access token belongs to.
 */
export const deviceSessionSchema = z.object({
  id: z.string(),
  signedInAt: z.string().datetime(),
  lastActiveAt: z.string().datetime(),
  userAgent: z.string().optional(),
  ip: z.string().optional(),
  current: z.boolean(),
});

/** GET /auth/sessions — revoked and expired families are omitted; newest activity first. */
export const deviceSessionListResponseSchema = z.object({
  sessions: z.array(deviceSessionSchema),
});
