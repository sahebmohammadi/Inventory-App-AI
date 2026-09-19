import type { CategoryListParams, SupplierListParams } from "../api";

export const categoriesQueryKey = ["categories"] as const;
export const categoryListQueryKey = (params: CategoryListParams) =>
  [...categoriesQueryKey, "list", params] as const;

export const suppliersQueryKey = ["suppliers"] as const;
export const supplierListQueryKey = (params: SupplierListParams) =>
  [...suppliersQueryKey, "list", params] as const;
