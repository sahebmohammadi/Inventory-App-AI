import type {
  EmailVerifyResendResponse,
  EmailVerifyResponse,
  PatchEmailResponse,
} from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { buildAppLink } from "../../lib/appLink.js";
import { User, type UserDoc } from "../../models/user.model.js";
import { devMailUrlFor } from "../email/devMailUrl.js";
import { dispatchEmail } from "../email/emailDispatch.js";
import { getTelegramSender } from "../telegram/telegramSender.js";
import { toUserEntity } from "./user.mapper.js";
import {
  findUsableVerificationToken,
  issueVerificationToken,
} from "./verificationToken.service.js";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Tells every ACTIVE ADMIN with a Linked Telegram that an Account is now Approvable. Best
 * effort: someone else's Telegram outage must never fail the person verifying their email.
 */
async function notifyAdminsAccountApprovable(account: UserDoc): Promise<void> {
  try {
    const admins = await User.find({ role: "ADMIN", status: "ACTIVE", telegramId: { $ne: null } });
    const text = `${account.displayName} (${account.email}) verified their email and is waiting for approval.`;

    await Promise.all(
      admins.map(async (admin) => {
        try {
          await getTelegramSender().sendMessage(admin.telegramId!, text);
        } catch (err) {
          console.error(
            `[verify-email] approvable notice failed admin=${String(admin._id)} error=${errorMessage(err)}`,
          );
        }
      }),
    );
  } catch (err) {
    console.error(`[verify-email] approvable notice failed error=${errorMessage(err)}`);
  }
}

/** POST /auth/email/verify — public; the emailed token is the proof, and the user is never returned. */
export async function verifyEmail(token: string): Promise<EmailVerifyResponse> {
  const record = await findUsableVerificationToken(token, "EMAIL_VERIFY");

  const account = await User.findById(record.user);
  if (!account) {
    throw new AppError("TOKEN_INVALID", "This verification link is invalid");
  }

  record.usedAt = new Date();
  await record.save();

  if (!account.emailVerified) {
    account.emailVerified = true;
    account.emailVerifiedAt = new Date();
    await account.save();
  }

  if (account.status === "PENDING") {
    await notifyAdminsAccountApprovable(account);
  }

  return { verified: true };
}

/**
 * Issues a fresh Email verification token (older ones stop working) and dispatches the email in
 * the background. Returns the link for the dev echo, when that's allowed.
 */
export async function sendEmailVerification(account: UserDoc): Promise<string | undefined> {
  const rawToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");
  const url = buildAppLink("/verify-email", rawToken);
  const { email, displayName } = account;
  dispatchEmail(account._id, "EMAIL_VERIFY", (emailService) =>
    emailService.sendEmailVerification(email, { displayName, url }),
  );
  return devMailUrlFor(url);
}

async function findSignedInAccount(userId: string): Promise<UserDoc> {
  const account = await User.findById(userId);
  if (!account) {
    throw new AppError("UNAUTHORIZED", "Authentication required");
  }
  return account;
}

function withDevMailUrl<T extends object>(body: T, devMailUrl: string | undefined) {
  return devMailUrl ? { ...body, devMailUrl } : body;
}

/** POST /auth/email/verify/resend — an already-verified Account gets the same generic answer. */
export async function resendEmailVerification(userId: string): Promise<EmailVerifyResendResponse> {
  const account = await findSignedInAccount(userId);
  if (account.emailVerified) {
    return {};
  }
  return withDevMailUrl({}, await sendEmailVerification(account));
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

/**
 * PATCH /auth/email — lets an unverified person fix a mistyped address. A verified email is the
 * Account's identity anchor, so it can't be swapped by whoever holds the session.
 */
export async function changeUnverifiedEmail(
  userId: string,
  email: string,
): Promise<PatchEmailResponse> {
  const account = await findSignedInAccount(userId);
  if (account.emailVerified) {
    throw new AppError("FORBIDDEN", "A verified email can't be changed here");
  }

  if (account.email !== email) {
    const duplicateEmail = new AppError(
      "DUPLICATE_EMAIL",
      "An account with this email already exists",
    );
    if (await User.exists({ email, _id: { $ne: account._id } })) {
      throw duplicateEmail;
    }
    account.email = email;
    try {
      await account.save();
    } catch (err) {
      // Another Account claimed the address between the check and the save.
      throw isDuplicateKeyError(err) ? duplicateEmail : err;
    }
  }

  const devMailUrl = await sendEmailVerification(account);
  return withDevMailUrl({ user: toUserEntity(account) }, devMailUrl);
}
