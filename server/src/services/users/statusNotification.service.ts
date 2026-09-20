import type { AccountStatus } from "@inventory/shared";

import type { UserDoc } from "../../models/user.model.js";
import { getTelegramSender } from "../telegram/telegramSender.js";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Sub-PRD 01 §9: what the bot says about each decision an admin makes. Never names a credential. */
function statusMessage(account: UserDoc, previousStatus: AccountStatus): string | undefined {
  if (account.status === "ACTIVE") {
    return previousStatus === "REJECTED"
      ? "Your Inventory Manager account has been reinstated. You can sign in again."
      : "Your Inventory Manager account has been approved. You can sign in now.";
  }
  if (account.status === "REJECTED") {
    const reason = account.statusReason?.trim();
    return reason
      ? `Your Inventory Manager account has been rejected. Reason: ${reason}`
      : "Your Inventory Manager account has been rejected.";
  }
  return undefined;
}

/**
 * Tells a Linked Account that an admin changed its status. Best effort by design: a dead bot
 * must never fail the admin's request, so the send is awaited but its failure is only logged.
 */
export async function notifyStatusChange(
  account: UserDoc,
  previousStatus: AccountStatus,
): Promise<void> {
  if (account.telegramId == null) return;
  const text = statusMessage(account, previousStatus);
  if (!text) return;

  try {
    await getTelegramSender().sendMessage(account.telegramId, text);
  } catch (err) {
    console.error(
      `[users] status notice failed account=${String(account._id)} error=${errorMessage(err)}`,
    );
  }
}
