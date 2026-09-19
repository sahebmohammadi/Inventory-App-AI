import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CategoryCreateInput, CategoryUpdateInput } from "@inventory/shared";

import * as catalogApi from "../api";
import type { CategoryListParams } from "../api";
import { categoriesQueryKey, categoryListQueryKey } from "./queryKeys";

export function useCategories(params: CategoryListParams) {
  return useQuery({
    queryKey: categoryListQueryKey(params),
    queryFn: () => catalogApi.listCategories(params),
    placeholderData: keepPreviousData,
  });
}

/** Every write can move a category between pages or change its count, so all lists refetch. */
function useCategoryMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
  });
}

export function useCreateCategory() {
  return useCategoryMutation((input: CategoryCreateInput) => catalogApi.createCategory(input));
}

export function useUpdateCategory() {
  return useCategoryMutation(({ id, input }: { id: string; input: CategoryUpdateInput }) =>
    catalogApi.updateCategory(id, input),
  );
}

export function useDeleteCategory() {
  return useCategoryMutation((id: string) => catalogApi.deleteCategory(id));
}
