import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput, TelegramVerifyInput } from "@inventory/shared";

import * as authApi from "./api";

const POLLING_STATUSES = new Set(["AWAITING_START", "AWAITING_OTP"]);

export const meQueryKey = ["auth", "me"] as const;

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: authApi.me,
    retry: false,
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => authApi.register(input),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => authApi.login(input),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: meQueryKey });
    },
  });
}

export function useStartTelegramSession() {
  return useMutation({ mutationFn: authApi.startTelegramSession });
}

/** Polls every 2s only while the handshake is still live (auth PRD §4 step 2). */
export function useTelegramSessionStatus(sessionId: string | undefined) {
  return useQuery({
    queryKey: ["auth", "telegram-session", sessionId],
    queryFn: () => authApi.getTelegramSessionStatus(sessionId!),
    enabled: sessionId !== undefined,
    retry: false,
    refetchInterval: (query) =>
      query.state.data && POLLING_STATUSES.has(query.state.data.status) ? 2000 : false,
  });
}

export function useVerifyTelegramCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TelegramVerifyInput) => authApi.verifyTelegramCode(input),
    onSuccess: (response) => {
      if (response.status === "CONSUMED") {
        queryClient.setQueryData(meQueryKey, response.user);
      }
    },
  });
}

