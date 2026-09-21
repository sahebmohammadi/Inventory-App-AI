import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SettingsPatchInput } from "@inventory/shared";

import { dashboardQueryKey } from "@/features/dashboard/hooks";
import { productsQueryKey } from "@/features/products/hooks/queryKeys";

import * as settingsApi from "../api";
import { settingsQueryKey } from "./queryKeys";

/** Prefetched with the app shell, so money and stock badges have them before a page renders. */
export const settingsQueryOptions = queryOptions({
  queryKey: settingsQueryKey,
  queryFn: settingsApi.getSettings,
  staleTime: 5 * 60_000,
});

export function useSettings() {
  return useQuery(settingsQueryOptions);
}

/**
 * The new threshold changes which products the server calls low stock, so every product list and
 * the dashboard refetch; the currency only changes formatting, which reads the settings cache.
 */
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SettingsPatchInput) => settingsApi.updateSettings(input),
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsQueryKey, settings);
      void queryClient.invalidateQueries({ queryKey: productsQueryKey });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKey });
    },
  });
}
