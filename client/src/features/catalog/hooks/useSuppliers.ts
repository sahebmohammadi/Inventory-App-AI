import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupplierCreateInput, SupplierUpdateInput } from "@inventory/shared";

import * as catalogApi from "../api";
import type { SupplierListParams } from "../api";
import { suppliersQueryKey, supplierListQueryKey } from "./queryKeys";

export function useSuppliers(params: SupplierListParams) {
  return useQuery({
    queryKey: supplierListQueryKey(params),
    queryFn: () => catalogApi.listSuppliers(params),
    placeholderData: keepPreviousData,
  });
}

/** Every write can move a supplier between pages or change its count, so all lists refetch. */
function useSupplierMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: suppliersQueryKey }),
  });
}

export function useCreateSupplier() {
  return useSupplierMutation((input: SupplierCreateInput) => catalogApi.createSupplier(input));
}

export function useUpdateSupplier() {
  return useSupplierMutation(({ id, input }: { id: string; input: SupplierUpdateInput }) =>
    catalogApi.updateSupplier(id, input),
  );
}

export function useDeleteSupplier() {
  return useSupplierMutation((id: string) => catalogApi.deleteSupplier(id));
}
