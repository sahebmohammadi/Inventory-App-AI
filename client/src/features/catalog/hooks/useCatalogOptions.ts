import { useQuery } from "@tanstack/react-query";

import * as catalogApi from "../api";
import type { CategoryListParams, SupplierListParams } from "../api";
import { categoryListQueryKey, supplierListQueryKey } from "./queryKeys";

/** The most any list endpoint returns in one page. */
export const OPTIONS_LIMIT = 100;

export interface CatalogOption {
  id: string;
  label: string;
}

const CATEGORY_OPTIONS_PARAMS: CategoryListParams = {
  limit: OPTIONS_LIMIT,
  sort: "title",
  order: "asc",
};
const SUPPLIER_OPTIONS_PARAMS: SupplierListParams = {
  limit: OPTIONS_LIMIT,
  sort: "name",
  order: "asc",
};

/** Every category by title, for a filter or a picker. Shares its cache with the matching list. */
export function useCategoryOptions() {
  return useQuery({
    queryKey: categoryListQueryKey(CATEGORY_OPTIONS_PARAMS),
    queryFn: () => catalogApi.listCategories(CATEGORY_OPTIONS_PARAMS),
    select: (page): CatalogOption[] => page.items.map((item) => ({ id: item._id, label: item.title })),
  });
}

/** Every supplier by name, for a filter or a picker. Shares its cache with the matching list. */
export function useSupplierOptions() {
  return useQuery({
    queryKey: supplierListQueryKey(SUPPLIER_OPTIONS_PARAMS),
    queryFn: () => catalogApi.listSuppliers(SUPPLIER_OPTIONS_PARAMS),
    select: (page): CatalogOption[] => page.items.map((item) => ({ id: item._id, label: item.name })),
  });
}
