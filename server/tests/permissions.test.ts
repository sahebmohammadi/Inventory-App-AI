import { can, PERMISSIONS, type Permission } from "@inventory/shared";
import { describe, expect, it } from "vitest";

/*
 * PRD §4 / sub-PRD 02 §2, transcribed by hand. If shared/permissions.ts drifts from the PRD,
 * the failing row names the capability that changed.
 */
const MATRIX: { capability: string; permission: Permission; admin: boolean; staff: boolean }[] = [
  { capability: "View dashboard, products, categories, suppliers, movements", permission: "inventory:view", admin: true, staff: true },
  { capability: "Create / edit products · assign suppliers", permission: "products:edit", admin: true, staff: true },
  { capability: "Record movements", permission: "movements:record", admin: true, staff: true },
  { capability: "Archive / restore products", permission: "products:archive", admin: true, staff: false },
  { capability: "Create / edit categories and suppliers", permission: "catalog:edit", admin: true, staff: true },
  { capability: "Delete a category or supplier", permission: "catalog:delete", admin: true, staff: false },
  { capability: "Approve / reject / reinstate users, change roles", permission: "users:manage", admin: true, staff: false },
  { capability: "Resend verification, verify manually, temp passwords, unlink Telegram", permission: "users:credentials", admin: true, staff: false },
  { capability: "Edit settings", permission: "settings:edit", admin: true, staff: false },
  { capability: "Run reconcile", permission: "stock:reconcile", admin: true, staff: false },
  { capability: "Manage own profile and credentials", permission: "account:self", admin: true, staff: true },
];

describe("role → permission map matches the PRD matrix", () => {
  it.each(MATRIX)("$capability", ({ permission, admin, staff }) => {
    expect(can("ADMIN", permission)).toBe(admin);
    expect(can("STAFF", permission)).toBe(staff);
  });

  it("covers every Permission exactly once", () => {
    expect(MATRIX.map((row) => row.permission).sort()).toEqual([...PERMISSIONS].sort());
  });
});
