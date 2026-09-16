import type { Bot } from "grammy";
import type { Update } from "grammy/types";

import { secretsMatch } from "../../lib/crypto.js";

/** Constant-time check against `X-Telegram-Bot-Api-Secret-Token` (PRD §3.9). */
export function verifyWebhookSecret(headerValue: string | undefined, secret: string): boolean {
  return headerValue !== undefined && secretsMatch(headerValue, secret);
}

/**
 * Feeds a verified webhook update through the same entry point long polling uses (bot/bot.ts)
 * — one set of handlers, transport-agnostic. Telegram retries non-2xx responses, so a handler
 * error is logged rather than propagated; the caller still acknowledges receipt.
 */
export async function dispatchWebhookUpdate(bot: Bot, update: Update): Promise<void> {
  try {
    await bot.handleUpdate(update);
  } catch (err) {
    console.error("Telegram webhook handler error:", err);
  }
}
