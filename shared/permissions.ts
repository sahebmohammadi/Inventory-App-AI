import type { Role } from "./types";

/**
 * Role-based access control (PRD §4 / sub-PRD 02 §2). One Permission per row of the
 * permissions matrix, in the same order, so the two can be read side by side. The server
 * guards routes with these and the client shows or hides actions with the same map.
 *
 * Rules that depend on the target record rather than the caller's Role (self-protection, last
 * active admin, the approval gate, no negative stock) are not Permissions. They live in the
 * server's services.
 */
export const PERMISSIONS = [
  /** View dashboard, products, categories, suppliers, movements. */
  "inventory:view",
  /** Create / edit products, assign suppliers. */
  "products:edit",
  /** Record movements: Receive, Ship, Adjustment. */
  "movements:record",
  /** Archive / restore products. */
  "products:archive",
  /** Create / edit categories and suppliers. */
  "catalog:edit",
  /** Delete a category or supplier. */
  "catalog:delete",
  /** Approve / reject / reinstate users, change roles. */
  "users:manage",
  /** Resend verification, verify manually, issue temp passwords, unlink Telegram. */
  "users:credentials",
  /** Edit settings. */
  "settings:edit",
  /** Run reconcile. */
  "stock:reconcile",
  /** Manage own profile and credentials. */
  "account:self",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS = {
  ADMIN: PERMISSIONS,
  STAFF: ["inventory:view", "products:edit", "movements:record", "catalog:edit", "account:self"],
} as const satisfies Record<Role, readonly Permission[]>;

export function can(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly Permission[]).includes(permission);
}