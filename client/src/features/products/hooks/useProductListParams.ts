import { productSchemas } from "@inventory/shared";
import type { ProductSort, StockStatus } from "@inventory/shared";

import { enumParam, useUrlListState } from "@/lib/useUrlListState";

import type { ProductListParams } from "../api";

export const PAGE_SIZES = [20, 50, 100] as const;
const DEFAULT_SORT: ProductSort = "createdAt";

const FILTER_KEYS = ["search", "category", "supplier", "stockStatus"] as const;

/**
 * Page, page size, search, filters and the single sort column for `/products` and `/archived`,
 * kept in the URL (sub-PRD 04).
 */
export function useProductListParams() {
  const { searchParams, page, search, refilter, setPage, setSearch, clear } = useUrlListState();

  const limitParam = Number(searchParams.get("limit"));
  const limit = (PAGE_SIZES as readonly number[]).includes(limitParam)
    ? limitParam
    : PAGE_SIZES[0];
  const category = searchParams.get("category") ?? "";
  const supplier = searchParams.get("supplier") ?? "";
  const stockStatus =
    enumParam<StockStatus>(searchParams.get("stockStatus"), productSchemas.stockStatusSchema) ??
    "all";
  const sort =
    enumParam<ProductSort>(searchParams.get("sort"), productSchemas.productSortSchema) ??
    DEFAULT_SORT;
  const order: "asc" | "desc" = searchParams.get("order") === "asc" ? "asc" : "desc";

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
    setPage,
    setLimit: (next: number) =>
      refilter({ limit: next === PAGE_SIZES[0] ? undefined : String(next) }),
    setSearch,
    setCategory: (next: string) => refilter({ category: next }),
    setSupplier: (next: string) => refilter({ supplier: next }),
    setStockStatus: (next: StockStatus) =>
      refilter({ stockStatus: next === "all" ? undefined : next }),
    /** Clicking the sorted column flips its direction; a new column starts ascending. */
    toggleSort: (column: ProductSort) => {
      const nextOrder = column === sort ? (order === "asc" ? "desc" : "asc") : "asc";
      const isDefault = column === DEFAULT_SORT && nextOrder === "desc";
      refilter({
        sort: isDefault ? undefined : column,
        order: isDefault ? undefined : nextOrder,
      });
    },
    clearFilters: () => clear(FILTER_KEYS),
  };
}
