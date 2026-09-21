import { authSchemas } from "@inventory/shared";
import type { AccountStatus, Role } from "@inventory/shared";

import { enumParam, useUrlListState } from "@/lib/useUrlListState";

import type { UserListParams } from "../api";

/** The "Sort by" choices, mapped onto the contract's `sort` + `order` pair. */
export const USER_SORT_PRESETS = {
  newest: { sort: "createdAt", order: "desc", label: "Newest" },
  oldest: { sort: "createdAt", order: "asc", label: "Oldest" },
  nameAsc: { sort: "displayName", order: "asc", label: "Name A→Z" },
  nameDesc: { sort: "displayName", order: "desc", label: "Name Z→A" },
  lastLogin: { sort: "lastLoginAt", order: "desc", label: "Last login" },
} as const;

export type UserSortPreset = keyof typeof USER_SORT_PRESETS;

const DEFAULT_PRESET: UserSortPreset = "newest";

const FILTER_KEYS = ["search", "status", "role", "verified"] as const;

/** `"true"` / `"false"` in the URL, a boolean on the wire — the contract parses the string back. */
export type VerifiedFilter = "" | "true" | "false";

function presetFrom(sort: string | null, order: string | null): UserSortPreset {
  const match = (Object.keys(USER_SORT_PRESETS) as UserSortPreset[]).find((preset) => {
    const option = USER_SORT_PRESETS[preset];
    return option.sort === sort && option.order === order;
  });
  return match ?? DEFAULT_PRESET;
}

/**
 * Page, search, sort and the three filters for `/users`, kept in the URL (PRD §7) so a refresh
 * or a shared link shows the same page. Defaults are left out of the URL, and anything that
 * changes what's being listed goes back to page 1.
 */
export function useUserListParams() {
  const { searchParams, page, search, refilter, setPage, setSearch, clear } = useUrlListState();

  const status: AccountStatus | "" =
    enumParam<AccountStatus>(searchParams.get("status"), authSchemas.accountStatusSchema) ?? "";
  const role: Role | "" = enumParam<Role>(searchParams.get("role"), authSchemas.roleSchema) ?? "";
  const verifiedParam = searchParams.get("verified");
  const verified: VerifiedFilter =
    verifiedParam === "true" || verifiedParam === "false" ? verifiedParam : "";
  const sortPreset = presetFrom(searchParams.get("sort"), searchParams.get("order"));

  const option = USER_SORT_PRESETS[sortPreset];
  const query: UserListParams = {
    page,
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(role ? { role } : {}),
    ...(verified ? { verified: verified === "true" } : {}),
    sort: option.sort,
    order: option.order,
  };

  return {
    page,
    search,
    status,
    role,
    verified,
    sortPreset,
    /** True while anything narrows the list, so the empty state can offer to clear it. */
    isFiltered: Boolean(search || status || role || verified),
    /** What the list endpoint is called with. */
    query,
    setPage,
    setSearch,
    setStatus: (next: AccountStatus | "") => refilter({ status: next }),
    setRole: (next: Role | "") => refilter({ role: next }),
    setVerified: (next: VerifiedFilter) => refilter({ verified: next }),
    setSortPreset: (preset: UserSortPreset) => {
      const chosen = USER_SORT_PRESETS[preset];
      const isDefault = preset === DEFAULT_PRESET;
      refilter({
        sort: isDefault ? undefined : chosen.sort,
        order: isDefault ? undefined : chosen.order,
      });
    },
    clearFilters: () => clear(FILTER_KEYS),
  };
}
