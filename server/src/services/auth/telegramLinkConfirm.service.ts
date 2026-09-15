import type { TelegramLinkConfirmResponse } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { sha256Hex } from "../../lib/crypto.js";
import { User } from "../../models/user.model.js";
import { VerificationToken } from "../../models/verificationToken.model.js";

/**
 * POST /auth/telegram/link/confirm. Attaches the Telegram id/username the token carries to
 * the Account it names — never marks email verified (that stays a separate step) and never
 * issues a Device session (only re-signing in with Telegram does that afterwards).
 */
export async function confirmTelegramLink(token: string): Promise<TelegramLinkConfirmResponse> {
  const record = await VerificationToken.findOne({
    tokenHash: sha256Hex(token),
    purpose: "TELEGRAM_LINK",
    usedAt: null,
  });

  if (!record) {
    throw new AppError("TOKEN_INVALID", "This confirmation link is invalid");
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw new AppError("TOKEN_EXPIRED", "This confirmation link has expired");
  }

  const payload = record.payload;
  if (typeof payload?.telegramId !== "number") {
    throw new AppError("TOKEN_INVALID", "This confirmation link is invalid");
  }
  const telegramId = payload.telegramId;
  const telegramUsername =
    typeof payload.telegramUsername === "string" ? payload.telegramUsername : undefined;

  const account = await User.findById(record.user);
  if (!account) {
    throw new AppError("TOKEN_INVALID", "This confirmation link is invalid");
  }

  // Re-check at confirm time: either side may have gained a Linked Telegram since the email
  // was sent. Either case is refused, and nothing changes.
  if (account.telegramId != null) {
    throw new AppError("TELEGRAM_ALREADY_LINKED", "This account already has a Linked Telegram");
  }

  const takenByAnother = await User.findOne({ telegramId, _id: { $ne: account._id } });
  if (takenByAnother) {
    throw new AppError("TELEGRAM_ALREADY_LINKED", "This Telegram account is already linked elsewhere");
  }

  account.telegramId = telegramId;
  account.telegramUsername = telegramUsername;
  await account.save();

  record.usedAt = new Date();
  await record.save();

  return { linked: true };
}
