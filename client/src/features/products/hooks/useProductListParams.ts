import { productSchemas } from "@inventory/shared";
import type { ProductSort, StockStatus } from "@inventory/shared";
import { useCallback } from "react";
import { useSearchParams } from "react-router";

import type { ProductListParams } from "../api";

export const PAGE_SIZES = [20, 50, 100] as const;
const DEFAULT_SORT: ProductSort = "createdAt";

function parsed<T extends string>(
  value: string | null,
  schema: { safeParse: (input: unknown) => { success: boolean } },
): T | undefined {
  return value && schema.safeParse(value).success ? (value as T) : undefined;
}

/**
 * Page, page size, search, filters and the single sort column for `/products`, kept in the URL
 * so a refresh or a shared link shows the same page (sub-PRD 04). Defaults stay out of the URL,
 * and anything that changes what is listed goes back to page 1.
 */
export function useProductListParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  const limitParam = Number(searchParams.get("limit"));
  const limit = (PAGE_SIZES as readonly number[]).includes(limitParam) ? limitParam : PAGE_SIZES[0];
  const search = searchParams.get("search") ?? "";
  const category = searchParams.get("category") ?? "";
  const supplier = searchParams.get("supplier") ?? "";
  const stockStatus: StockStatus = parsed<StockStatus>(searchParams.get("stockStatus"), productSchemas.stockStatusSchema) ?? "all";
  const sort = parsed<ProductSort>(searchParams.get("sort"), productSchemas.productSortSchema) ?? DEFAULT_SORT;
  const order: "asc" | "desc" = searchParams.get("order") === "asc" ? "asc" : "desc";

  // Stable across renders: the toolbar debounces search on a timer keyed to `setSearch`.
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

  const query: ProductListParams = {
    page,
    limit,
    ...(search ? { search } : {}),
    ...(category ? { category } : {}),
    ...(supplier ? { supplier } : {}),
    ...(stockStatus !== "all" ? { stockStatus } : {}),
    sort,
    order,
  };

  return {
    page,
    limit,
    search,
    category,
    supplier,
    stockStatus,
    sort,
    order,
    isFiltered: Boolean(search || category || supplier || stockStatus !== "all"),
    query,
    setPage: (next: number) => update({ page: next > 1 ? String(next) : undefined }),
    setLimit: (next: number) => update({ limit: next === PAGE_SIZES[0] ? undefined : String(next), page: undefined }),
    setSearch,
    setCategory: (next: string) => update({ category: next || undefined, page: undefined }),
    setSupplier: (next: string) => update({ supplier: next || undefined, page: undefined }),
    setStockStatus: (next: StockStatus) =>
      update({ stockStatus: next === "all" ? undefined : next, page: undefined }),
    /** Clicking the sorted column flips its direction; a new column starts ascending. */
    toggleSort: (column: ProductSort) => {
      const nextOrder = column === sort ? (order === "asc" ? "desc" : "asc") : "asc";
      const isDefault = column === DEFAULT_SORT && nextOrder === "desc";
      update({
        sort: isDefault ? undefined : column,
        order: isDefault ? undefined : nextOrder,
        page: undefined,
      });
    },
    clearFilters: () =>
      update({ search: undefined, category: undefined, supplier: undefined, stockStatus: undefined, page: undefined }),
  };
}
