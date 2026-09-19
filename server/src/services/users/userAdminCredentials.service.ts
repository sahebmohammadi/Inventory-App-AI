import type { EmailVerifyResendResponse, User as UserEntity } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { randomTemporaryPassword } from "../../lib/crypto.js";
import { hashPassword } from "../../lib/password.js";
import type { UserDoc } from "../../models/user.model.js";
import { sendEmailVerification } from "../auth/emailVerification.service.js";
import { revokeAllRefreshTokens } from "../auth/sessionRevocation.service.js";
import { toUserEntity } from "../auth/user.mapper.js";
import { findTargetAccount } from "./findTargetAccount.js";

/** Pending CONTRACT-CHANGES.md (2026-09-19): `tempPasswordResponseSchema` in /shared. */
export interface TemporaryPasswordResponse {
  temporaryPassword: string;
}

/**
 * POST /users/:id/password/temp. The plaintext exists only in this return value. It is never
 * stored or logged. Adds a password Credential to a Telegram-only Account, and signs the
 * Account out everywhere, since whoever held its sessions may not be its owner.
 */
export async function issueTemporaryPassword(targetId: string): Promise<TemporaryPasswordResponse> {
  const target = await findTargetAccount(targetId);
  const temporaryPassword = randomTemporaryPassword();

  target.passwordHash = await hashPassword(temporaryPassword);
  target.mustChangePassword = true;
  await target.save();
  await revokeAllRefreshTokens(target._id);

  return { temporaryPassword };
}

/**
 * POST /users/:id/email/verify-manually. This is the pre-Brevo escape hatch. The typed
 * confirmation happens in the UI. The server records which admin vouched for the address.
 */
export async function verifyEmailManually(actor: UserDoc, targetId: string): Promise<UserEntity> {
  const target = await findTargetAccount(targetId);
  if (!target.emailVerified) {
    target.emailVerified = true;
    target.emailVerifiedAt = new Date();
    target.emailVerifiedManuallyBy = actor._id;
    await target.save();
  }
  return toUserEntity(target);
}

/** POST /users/:id/email/verify/resend. Same generic answer as the self-service resend. */
export async function resendVerificationFor(targetId: string): Promise<EmailVerifyResendResponse> {
  const target = await findTargetAccount(targetId);
  if (target.emailVerified) return {};
  const devMailUrl = await sendEmailVerification(target);
  return devMailUrl ? { devMailUrl } : {};
}

/** DELETE /users/:id/credentials/telegram. An Account always keeps at least one Credential. */
export async function unlinkTelegramFor(targetId: string): Promise<UserEntity> {
  const target = await findTargetAccount(targetId);
  if (target.telegramId == null) return toUserEntity(target);

  if (!target.passwordHash) {
    throw new AppError("LAST_CREDENTIAL", "Telegram is this user's only way to sign in");
  }
  target.telegramId = undefined;
  target.telegramUsername = undefined;
  await target.save();
  return toUserEntity(target);
}
