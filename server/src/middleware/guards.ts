import type { Permission } from "@inventory/shared";

import { requireActive } from "./requireActive.js";
import { requireAuth } from "./requireAuth.js";
import { requirePasswordChanged } from "./requirePasswordChanged.js";
import { requirePermission } from "./requirePermission.js";
import { requireVerified } from "./requireVerified.js";

/*
 * The guard chains business routes use; no route assembles one by hand. Order follows the Gate
 * order in CONTEXT.md, so the first error matches the Gate screen shown. The routes an Account
 * uses to get out of a Gate use bare `requireAuth` instead.
 */

/** Signed in with no Gate: verified, own password set, and ACTIVE. Any role. */
export const authenticated = [
  requireAuth,
  requireVerified,
  requirePasswordChanged,
  requireActive,
] as const;

/**
 * No Gate, and the Account's Role grants `permission` (shared/permissions.ts). Every business
 * route uses this; there is no role check anywhere else.
 */
export function authorized(permission: Permission) {
  return [...authenticated, requirePermission(permission)] as const;
}
