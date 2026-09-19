import type { TelegramLinkConfirmResponse } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { attachTelegram } from "./credentials.service.js";
import { findUsableVerificationToken } from "./verificationToken.service.js";

/**
 * POST /auth/telegram/link/confirm. Attaches the Telegram id/username the token carries to
 * the Account it names — never marks email verified (that stays a separate step) and never
 * issues a Device session (only re-signing in with Telegram does that afterwards).
 */
export async function confirmTelegramLink(token: string): Promise<TelegramLinkConfirmResponse> {
  const record = await findUsableVerificationToken(token, "TELEGRAM_LINK");

  const payload = record.payload;
  if (typeof payload?.telegramId !== "number") {
    throw new AppError("TOKEN_INVALID", "This confirmation link is invalid");
  }
  const telegramId = payload.telegramId;
  const telegramUsername =
    typeof payload.telegramUsername === "string" ? payload.telegramUsername : undefined;

  // Re-checked at confirm time: either side may have gained a Linked Telegram since the email
  // was sent. Either case is refused, and nothing changes.
  await attachTelegram(record.user, telegramId, telegramUsername);

  record.usedAt = new Date();
  await record.save();

  return { linked: true };
}
