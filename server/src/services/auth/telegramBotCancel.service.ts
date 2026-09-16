import { AuthSession } from "../../models/authSession.model.js";

export const CANCEL_CONFIRMATION_REPLY = "Sign-in cancelled. Start over anytime from the website.";
export const CANCEL_NOTHING_LIVE_REPLY = "Nothing to cancel — there's no sign-in in progress.";

/**
 * Handles `/cancel` — ends whatever live (non-CONSUMED) Auth session is bound to this Telegram
 * id, regardless of purpose, so the next status poll sees SESSION_EXPIRED and the browser tab
 * offers Start over (findLiveSession/getTelegramSessionStatus already treat a missing session
 * that way — no separate "cancelled" state is needed). A Telegram id with nothing live gets a
 * harmless reply instead of an error.
 */
export async function handleTelegramCancel(telegramId: number): Promise<{ message: string }> {
  const result = await AuthSession.deleteMany({
    telegramId,
    status: { $ne: "CONSUMED" },
  });

  return {
    message: result.deletedCount > 0 ? CANCEL_CONFIRMATION_REPLY : CANCEL_NOTHING_LIVE_REPLY,
  };
}
