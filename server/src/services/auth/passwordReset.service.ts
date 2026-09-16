import { AppError } from "../../lib/AppError.js";
import { buildAppLink } from "../../lib/appLink.js";
import { hashPassword } from "../../lib/password.js";
import { RefreshToken } from "../../models/refreshToken.model.js";
import { User } from "../../models/user.model.js";
import { VerificationToken } from "../../models/verificationToken.model.js";
import { dispatchEmail } from "../email/emailDispatch.js";
import { consumeRateLimit } from "../rateLimit/rateLimiter.service.js";
import { sendEmailVerification } from "./emailVerification.service.js";
import { recordAttempt } from "./loginAttempt.service.js";
import {
  findUsableVerificationToken,
  issueVerificationToken,
} from "./verificationToken.service.js";

const RESET_REQUESTS_PER_EMAIL = 3;
const ONE_HOUR_MS = 60 * 60 * 1000;

const inFlight = new Set<Promise<void>>();

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Consumes the per-email reset limit (PRD §3.10). Runs before any Account lookup, so an unknown
 * email spends the same budget as a real one and the 429 reveals nothing.
 */
export async function consumePasswordResetEmailLimit(email: string): Promise<void> {
  await consumeRateLimit(`password-reset:email:${email}`, RESET_REQUESTS_PER_EMAIL, ONE_HOUR_MS);
}

async function sendResetOrVerification(email: string): Promise<void> {
  const account = await User.findOne({ email });
  if (!account) {
    return;
  }

  // Recovery must never bypass Email verification: an unverified Account gets that link instead.
  if (!account.emailVerified) {
    await sendEmailVerification(account);
    return;
  }

  const rawToken = await issueVerificationToken(account._id, "PASSWORD_RESET");
  const url = buildAppLink("/reset-password", rawToken);
  const { displayName } = account;
  dispatchEmail(account._id, "PASSWORD_RESET", (emailService) =>
    emailService.sendPasswordReset(email, { displayName, url }),
  );
}

/**
 * POST /auth/password/reset/request, after the 204 is sent. Fire-and-forget: the Account lookup
 * happens only here, so neither the response body nor its timing depends on whether the email
 * has an Account. Account status isn't considered — sign-in stays gated anyway.
 */
export function continuePasswordResetRequest(email: string): void {
  const job = sendResetOrVerification(email).catch((err: unknown) => {
    console.error(`[password-reset] request failed error=${errorMessage(err)}`);
  });
  inFlight.add(job);
  void job.finally(() => inFlight.delete(job));
}

/** Test-only: resolves once every background reset request has settled. */
export async function waitForPasswordResetRequests(): Promise<void> {
  while (inFlight.size > 0) {
    await Promise.all(inFlight);
  }
}

/** GET /auth/password/reset/check — never consumes the token. */
export async function checkPasswordResetToken(token: string): Promise<void> {
  await findUsableVerificationToken(token, "PASSWORD_RESET");
}

/**
 * POST /auth/password/reset/complete. Sets the password (adding one to a Telegram-only Account),
 * signs out every Device session, and records a successful attempt so any lockout lifts. It
 * issues no session: the person signs in fresh with the new password.
 */
export async function completePasswordReset(
  token: string,
  newPassword: string,
  ip: string | undefined,
): Promise<void> {
  const record = await findUsableVerificationToken(token, "PASSWORD_RESET");

  const account = await User.findById(record.user);
  if (!account) {
    throw new AppError("TOKEN_INVALID", "This reset link is invalid");
  }

  // Claimed atomically before the password changes, so two concurrent uses can't both succeed.
  const claimed = await VerificationToken.updateOne(
    { _id: record._id, usedAt: null },
    { usedAt: new Date() },
  );
  if (claimed.modifiedCount === 0) {
    throw new AppError("TOKEN_INVALID", "This reset link is invalid");
  }

  account.passwordHash = await hashPassword(newPassword);
  account.mustChangePassword = false;
  await account.save();

  await RefreshToken.updateMany(
    { user: account._id, revokedAt: null },
    { revokedAt: new Date() },
  );

  await recordAttempt(account.email, ip, true);
}
