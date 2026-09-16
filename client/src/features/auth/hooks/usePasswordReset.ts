import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PasswordResetCompleteInput, PasswordResetRequestInput } from "@inventory/shared";

import * as authApi from "../api";
import { meQueryKey, passwordResetCheckQueryKey } from "./queryKeys";

export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (input: PasswordResetRequestInput) => authApi.requestPasswordReset(input),
  });
}

/** Checks the emailed link before asking for a password; never consumes it. */
export function usePasswordResetCheck(token: string) {
  return useQuery({
    queryKey: passwordResetCheckQueryKey(token),
    queryFn: () => authApi.checkPasswordReset(token),
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Completing a reset signs out every Device, so any cached session is stale. */
export function useCompletePasswordReset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PasswordResetCompleteInput) => authApi.completePasswordReset(input),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: meQueryKey });
    },
  });
}
