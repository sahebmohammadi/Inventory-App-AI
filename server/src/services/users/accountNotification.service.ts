import type { AccountStatus, Role } from "@inventory/shared";

import { buildAppPageLink } from "../../lib/appLink.js";
import type { UserDoc } from "../../models/user.model.js";
import { dispatchEmail } from "../email/emailDispatch.js";
import { getTelegramSender } from "../telegram/telegramSender.js";

export interface PreviousAccountState {
  status: AccountStatus;
  role: Role;
}

const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", STAFF: "Staff" };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Sub-PRD 01 §9: what the bot says about each decision an admin makes. Never names a credential. */
function statusMessage(account: UserDoc, previousStatus: AccountStatus): string | undefined {
  if (account.status === "ACTIVE") {
    const loginLink = buildAppPageLink("/login");
    return previousStatus === "REJECTED"
      ? `Your Inventory Manager account has been reinstated. You can sign in again: ${loginLink}`
      : `Your Inventory Manager account has been approved. You can sign in now: ${loginLink}`;
  }
  if (account.status === "REJECTED") {
    const reason = account.statusReason?.trim();
    return reason
      ? `Your Inventory Manager account has been rejected. Reason: ${reason}`
      : "Your Inventory Manager account has been rejected.";
  }
  return undefined;
}

function roleMessage(role: Role): string {
  return `Your Inventory Manager role is now ${ROLE_LABELS[role]}.`;
}

async function sendTelegram(account: UserDoc, text: string): Promise<void> {
  if (account.telegramId == null) return;
  try {
    await getTelegramSender().sendMessage(account.telegramId, text);
  } catch (err) {
    console.error(
      `[users] account notice failed account=${String(account._id)} error=${errorMessage(err)}`,
    );
  }
}

/**
 * Tells an Account that an admin changed its status or role, by Telegram (if linked) and email
 * (if verified — account news never goes to an address nobody confirmed). A role change is only
 * announced to an ACTIVE Account; before that it can't sign in, so the role means nothing yet.
 * Best effort by design: neither channel can fail the admin's request.
 */
export async function notifyAccountChange(
  account: UserDoc,
  previous: PreviousAccountState,
): Promise<void> {
  const statusText =
    account.status !== previous.status ? statusMessage(account, previous.status) : undefined;
  const announceRole = account.role !== previous.role && account.status === "ACTIVE";
  const lines = [statusText, announceRole ? roleMessage(account.role) : undefined].filter(
    (line): line is string => line !== undefined,
  );
  if (lines.length === 0) return;

  if (account.emailVerified) {
    const { email, displayName, status, role, statusReason } = account;
    if (statusText) {
      dispatchEmail(account._id, "ACCOUNT_STATUS_CHANGED", (emailService) =>
        emailService.sendAccountStatusChanged(email, {
          displayName,
          status,
          previousStatus: previous.status,
          ...(statusReason ? { reason: statusReason } : {}),
        }),
      );
    }
    if (announceRole) {
      dispatchEmail(account._id, "ACCOUNT_ROLE_CHANGED", (emailService) =>
        emailService.sendAccountRoleChanged(email, { displayName, role }),
      );
    }
  }

  await sendTelegram(account, lines.join("\n\n"));
}
