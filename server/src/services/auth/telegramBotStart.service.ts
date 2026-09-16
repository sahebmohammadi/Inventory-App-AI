import { randomOtp, sha256Hex } from "../../lib/crypto.js";
import { AuthSession } from "../../models/authSession.model.js";
import { OTP_TTL_MS } from "./telegramSession.service.js";

export const GENERIC_EXPIRED_REPLY =
  "This link has expired or was already used. Please start over on the website.";

export interface TelegramStartInput {
  nonce: string;
  telegramId: number;
  telegramUsername?: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Handles `/start <nonce>` — called by the bot handler for both polling and (later) webhook
 * transport. The nonce is attacker-controlled, so it's looked up only by hash, and a reused,
 * unknown, or expired one gets the same generic reply with no state change (PRD §3.4 step 3).
 */
export async function handleTelegramStart(input: TelegramStartInput): Promise<{ message: string }> {
  const session = await AuthSession.findOne({
    nonceHash: sha256Hex(input.nonce),
    status: "AWAITING_START",
  });

  if (!session || session.expiresAt.getTime() < Date.now()) {
    return { message: GENERIC_EXPIRED_REPLY };
  }

  // One live LOGIN Auth session per Telegram id: binding here invalidates any other.
  await AuthSession.deleteMany({
    _id: { $ne: session._id },
    purpose: "LOGIN",
    telegramId: input.telegramId,
    status: { $ne: "CONSUMED" },
  });

  const otp = randomOtp();
  const otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  const prefillDisplayName = [input.firstName, input.lastName].filter(Boolean).join(" ").trim();

  session.telegramId = input.telegramId;
  session.telegramUsername = input.telegramUsername;
  session.prefillDisplayName = prefillDisplayName || undefined;
  session.otpHash = sha256Hex(otp);
  session.otpExpiresAt = otpExpiresAt;
  session.status = "AWAITING_OTP";
  session.lastSentAt = new Date();
  session.expiresAt = session.expiresAt.getTime() < otpExpiresAt.getTime() ? otpExpiresAt : session.expiresAt;
  await session.save();

  return {
    message: `Your sign-in code is ${otp}\n\nNever share this code with anyone, even someone claiming to be support.`,
  };
}
