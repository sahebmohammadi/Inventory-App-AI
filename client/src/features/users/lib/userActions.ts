import type { Permission, User } from "@inventory/shared";

export type UserActionKind =
  | "approve"
  | "reject"
  | "reinstate"
  | "changeRole"
  | "resendVerification"
  | "verifyManually"
  | "tempPassword"
  | "unlinkTelegram";

export interface UserActionDescriptor {
  kind: UserActionKind;
  label: string;
  /** The two groups the row menu separates: status changes and credentials. */
  permission: Extract<Permission, "users:manage" | "users:credentials">;
  /**
   * Set when the server would refuse this action for this row. `short` shows in the menu so a
   * touch user sees it too; `detail` is the fuller sentence in the tooltip.
   */
  blocked?: { short: string; detail: string };
  destructive?: boolean;
}

const UNVERIFIED_SHORT = "Email not verified";

function verificationBlock(verb: string) {
  return {
    short: UNVERIFIED_SHORT,
    detail: `${verb} needs a verified email address. Resend verification, or verify it manually, first.`,
  };
}

const SELF_SHORT = "This is your account";

/**
 * The actions a row offers, and which of them the server would refuse. Inapplicable actions are
 * left out entirely; ones that are relevant but blocked stay visible with their reason, so the
 * admin can see what to fix. Mirrors the rules in the server's user services — the server stays
 * the real boundary, this only avoids requests that would come back as errors.
 *
 * `LAST_ADMIN` is deliberately absent: only the server can count the remaining active admins,
 * so demoting the last one is caught by the error it returns.
 */
export function userActionsFor(target: User, signedInId?: string): UserActionDescriptor[] {
  const isSelf = target._id === signedInId;
  const actions: UserActionDescriptor[] = [];

  if (target.status === "PENDING") {
    actions.push({
      kind: "approve",
      label: "Approve",
      permission: "users:manage",
      ...(target.emailVerified ? {} : { blocked: verificationBlock("Approving") }),
    });
  }
  if (target.status === "REJECTED") {
    actions.push({
      kind: "reinstate",
      label: "Reinstate",
      permission: "users:manage",
      ...(target.emailVerified ? {} : { blocked: verificationBlock("Reinstating") }),
    });
  }
  if (target.status !== "REJECTED") {
    actions.push({
      kind: "reject",
      label: "Reject",
      permission: "users:manage",
      destructive: true,
      ...(isSelf
        ? { blocked: { short: SELF_SHORT, detail: "You can't reject your own account." } }
        : {}),
    });
  }
  actions.push({
    kind: "changeRole",
    label: target.role === "ADMIN" ? "Make staff" : "Make admin",
    permission: "users:manage",
    ...(isSelf && target.role === "ADMIN"
      ? { blocked: { short: SELF_SHORT, detail: "You can't remove your own admin role." } }
      : {}),
  });

  if (!target.emailVerified) {
    actions.push({
      kind: "resendVerification",
      label: "Resend verification",
      permission: "users:credentials",
    });
    actions.push({
      kind: "verifyManually",
      label: "Verify manually",
      permission: "users:credentials",
    });
  }
  actions.push({
    kind: "tempPassword",
    label: "Issue temporary password",
    permission: "users:credentials",
  });
  // An Account always keeps one way to sign in, so Telegram can only go once a password exists.
  if (target.telegramId != null && target.hasPassword) {
    actions.push({
      kind: "unlinkTelegram",
      label: "Unlink Telegram",
      permission: "users:credentials",
      destructive: true,
    });
  }

  return actions;
}
