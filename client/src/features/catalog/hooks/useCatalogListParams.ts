import { useUrlListState } from "@/lib/useUrlListState";

/** The four "Sort by" choices; `name` is the entity's title or name field. */
export const SORT_PRESETS = {
  newest: { sort: "createdAt", order: "desc", label: "Newest" },
  oldest: { sort: "createdAt", order: "asc", label: "Oldest" },
  nameAsc: { sort: "name", order: "asc", label: "Name A→Z" },
  nameDesc: { sort: "name", order: "desc", label: "Name Z→A" },
} as const;

export type SortPreset = keyof typeof SORT_PRESETS;

const DEFAULT_PRESET: SortPreset = "newest";

function presetFrom(sort: string | null, order: string | null, nameField: string): SortPreset {
  const match = (Object.keys(SORT_PRESETS) as SortPreset[]).find((preset) => {
    const option = SORT_PRESETS[preset];
    const field = option.sort === "name" ? nameField : option.sort;
    return field === sort && option.order === order;
  });
  return match ?? DEFAULT_PRESET;
}

/**
 * Page, search and sort for a catalog grid, kept in the URL (PRD §7) so a refresh or a shared
 * link shows the same page. Defaults are left out of the URL. Changing search or sort goes back
 * to page 1.
 */
export function useCatalogListParams<TNameField extends "title" | "name">(nameField: TNameField) {
  const { searchParams, page, search, refilter, setPage, setSearch } = useUrlListState();
  const sortPreset = presetFrom(searchParams.get("sort"), searchParams.get("order"), nameField);

  const option = SORT_PRESETS[sortPreset];
  const sort = (option.sort === "name" ? nameField : option.sort) as TNameField | "createdAt";

  return {
    page,
    search,
    sortPreset,
    /** What the list endpoint is called with. */
    query: {
      page,
      ...(search ? { search } : {}),
      sort,
      order: option.order,
    },
    setPage,
    setSearch,
    setSortPreset: (preset: SortPreset) => {
      const chosen = SORT_PRESETS[preset];
      const isDefault = preset === DEFAULT_PRESET;
      refilter({
        sort: isDefault ? undefined : chosen.sort === "name" ? nameField : chosen.sort,
        order: isDefault ? undefined : chosen.order,
      });
    },
  };
}
