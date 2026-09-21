import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { BulkSupplierAssignInput, MovementCreateInput, ProductCreateInput, ProductUpdateInput } from "@inventory/shared";

import { categoriesQueryKey, suppliersQueryKey } from "@/features/catalog/hooks";
import { dashboardQueryKey } from "@/features/dashboard/hooks";
import { movementsQueryKey } from "@/features/movements/hooks";

import * as productsApi from "../api";
import type { ProductListParams, ProductMovementParams } from "../api";
import { productDetailQueryKey, productListQueryKey, productMovementsQueryKey, productsQueryKey } from "./queryKeys";

export function useProducts(params: ProductListParams, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: productListQueryKey(params),
    queryFn: () => productsApi.listProducts(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One product by id — for a chip that names a product the list may not include (an archived one). */
export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: productDetailQueryKey(id ?? ""),
    queryFn: () => productsApi.getProduct(id ?? ""),
    enabled: Boolean(id),
  });
}

/**
 * Every write can move a product between pages or filters, and changes the category and
 * supplier product counts shown on their cards, so all of those refetch. Creating (an opening
 * receipt), archiving and restoring also change the dashboard's stock figures.
 */
function useProductMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: productsQueryKey }),
        queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
        queryClient.invalidateQueries({ queryKey: suppliersQueryKey }),
        queryClient.invalidateQueries({ queryKey: dashboardQueryKey }),
      ]),
  });
}

export function useCreateProduct() {
  return useProductMutation((input: ProductCreateInput) => productsApi.createProduct(input));
}

export function useUpdateProduct() {
  return useProductMutation(({ id, input }: { id: string; input: ProductUpdateInput }) =>
    productsApi.updateProduct(id, input),
  );
}

export function useArchiveProduct() {
  return useProductMutation((id: string) => productsApi.archiveProduct(id));
}

export function useRestoreProduct() {
  return useProductMutation((id: string) => productsApi.restoreProduct(id));
}

export function useAssignSupplier() {
  return useProductMutation((input: BulkSupplierAssignInput) => productsApi.assignSupplier(input));
}

/**
 * A movement changes the product's quantity, its history, the ledger and the dashboard, so all
 * of them refetch (client/CLAUDE.md). Category and supplier counts don't move.
 */
export function useRecordMovement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MovementCreateInput) => productsApi.recordMovement(input),
    onSuccess: () => invalidateAfterMovement(queryClient),
  });
}

export function invalidateAfterMovement(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: productsQueryKey }),
    queryClient.invalidateQueries({ queryKey: movementsQueryKey }),
    queryClient.invalidateQueries({ queryKey: dashboardQueryKey }),
  ]);
}

export function useProductMovements(productId: string, params: ProductMovementParams) {
  return useQuery({
    queryKey: productMovementsQueryKey(productId, params),
    queryFn: () => productsApi.listProductMovements(productId, params),
    placeholderData: keepPreviousData,
  });
}
