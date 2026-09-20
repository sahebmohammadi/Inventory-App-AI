import { authSchemas } from "@inventory/shared";
import type { AccountStatus, Role } from "@inventory/shared";
import { useCallback } from "react";
import { useSearchParams } from "react-router";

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

/** `"true"` / `"false"` in the URL, a boolean on the wire — the contract parses the string back. */
export type VerifiedFilter = "" | "true" | "false";

function presetFrom(sort: string | null, order: string | null): UserSortPreset {
  const match = (Object.keys(USER_SORT_PRESETS) as UserSortPreset[]).find((preset) => {
    const option = USER_SORT_PRESETS[preset];
    return option.sort === sort && option.order === order;
  });
  return match ?? DEFAULT_PRESET;
}

function enumParam<T extends string>(
  value: string | null,
  schema: { safeParse: (input: unknown) => { success: boolean } },
): T | "" {
  return value && schema.safeParse(value).success ? (value as T) : "";
}

/**
 * Page, search, sort and the three filters for `/users`, kept in the URL (PRD §7) so a refresh
 * or a shared link shows the same page. Defaults are left out of the URL, and anything that
 * changes what's being listed goes back to page 1.
 */
export function useUserListParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  const search = searchParams.get("search") ?? "";
  const status = enumParam<AccountStatus>(
    searchParams.get("status"),
    authSchemas.accountStatusSchema,
  );
  const role = enumParam<Role>(searchParams.get("role"), authSchemas.roleSchema);
  const verifiedParam = searchParams.get("verified");
  const verified: VerifiedFilter =
    verifiedParam === "true" || verifiedParam === "false" ? verifiedParam : "";
  const sortPreset = presetFrom(searchParams.get("sort"), searchParams.get("order"));

  // Stable across renders: the toolbar debounces search on a timer keyed to `setSearch`, and a
  // fresh closure each render would restart that timer whenever anything else re-rendered.
  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setSearch = useCallback(
    (next: string) => update({ search: next.trim() || undefined, page: undefined }),
    [update],
  );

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
    setPage: (nextPage: number) => update({ page: nextPage > 1 ? String(nextPage) : undefined }),
    setSearch,
    setStatus: (next: AccountStatus | "") => update({ status: next || undefined, page: undefined }),
    setRole: (next: Role | "") => update({ role: next || undefined, page: undefined }),
    setVerified: (next: VerifiedFilter) => update({ verified: next || undefined, page: undefined }),
    setSortPreset: (preset: UserSortPreset) => {
      const chosen = USER_SORT_PRESETS[preset];
      const isDefault = preset === DEFAULT_PRESET;
      update({
        sort: isDefault ? undefined : chosen.sort,
        order: isDefault ? undefined : chosen.order,
        page: undefined,
      });
    },
    clearFilters: () =>
      update({ search: undefined, status: undefined, role: undefined, verified: undefined, page: undefined }),
  };
}
