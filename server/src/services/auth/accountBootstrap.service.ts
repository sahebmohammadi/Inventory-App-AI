import type { AccountStatus, Role } from "@inventory/shared";

import { User } from "../../models/user.model.js";

export interface BootstrapAccountFields {
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  emailVerifiedAt: Date | null;
}

export interface BootstrapResolution {
  isFirstAccount: boolean;
  fields: BootstrapAccountFields;
}

/**
 * PRD §3.2 bootstrapping, pulled out of password registration so every account-creation path
 * (password registration, Telegram profile completion) shares one rule: the first account
 * ever created is ADMIN + ACTIVE + verified with no approval step, since an empty system
 * could otherwise never be approved by anyone.
 */
export async function resolveBootstrapAccountFields(): Promise<BootstrapResolution> {
  const isFirstAccount = (await User.countDocuments({})) === 0;
  return {
    isFirstAccount,
    fields: {
      role: isFirstAccount ? "ADMIN" : "STAFF",
      status: isFirstAccount ? "ACTIVE" : "PENDING",
      emailVerified: isFirstAccount,
      emailVerifiedAt: isFirstAccount ? new Date() : null,
    },
  };
}
