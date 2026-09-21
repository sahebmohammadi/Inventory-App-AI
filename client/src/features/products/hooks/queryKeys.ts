import type { ProductListParams, ProductMovementParams } from "../api";

export const productsQueryKey = ["products"] as const;

export const productListQueryKey = (params: ProductListParams) =>
  [...productsQueryKey, "list", params] as const;

export const productMovementsQueryKey = (productId: string, params?: ProductMovementParams) =>
  [...productsQueryKey, "movements", productId, ...(params ? [params] : [])] as const;

export const productDetailQueryKey = (id: string) => [...productsQueryKey, "detail", id] as const;
