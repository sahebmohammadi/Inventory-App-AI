import type { EmailVerifyResponse } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { User, type UserDoc } from "../../models/user.model.js";
import { getTelegramSender } from "../telegram/telegramSender.js";
import { findUsableVerificationToken } from "./verificationToken.service.js";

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
