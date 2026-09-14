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
