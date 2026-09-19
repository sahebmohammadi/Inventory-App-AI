import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as profileApi from "../api";
import { deviceSessionsQueryKey } from "./queryKeys";

export function useDeviceSessions() {
  return useQuery({ queryKey: deviceSessionsQueryKey, queryFn: profileApi.listDeviceSessions });
}

/** Signs this browser out too, so every cached query belongs to someone no longer here. */
export function useSignOutEverywhere() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: profileApi.signOutEverywhere,
    onSuccess: () => {
      queryClient.clear();
    },
  });
}
