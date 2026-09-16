import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  LoginInput,
  RegisterInput,
  TelegramCompleteInput,
  TelegramLinkConfirmInput,
  TelegramResendInput,
  TelegramSessionStatusResponse,
  TelegramVerifyInput,
} from "@inventory/shared";

import * as authApi from "./api";

const POLLING_STATUSES = new Set(["AWAITING_START", "AWAITING_OTP"]);

export const meQueryKey = ["auth", "me"] as const;

export function telegramSessionQueryKey(sessionId: string | undefined) {
  return ["auth", "telegram-session", sessionId] as const;
}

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
    queryKey: telegramSessionQueryKey(sessionId),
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
    onSuccess: (response, variables) => {
      if (response.status === "CONSUMED") {
        queryClient.setQueryData(meQueryKey, response.user);
        return;
      }
      // AWAITING_PROFILE: reflect it immediately so the status poll (which never revisits
      // this state) doesn't have to be relied on to move the UI to the profile step.
      queryClient.setQueryData(
        telegramSessionQueryKey(variables.sessionId),
        (old: TelegramSessionStatusResponse | undefined) =>
          old ? { ...old, status: response.status, prefill: response.prefill } : old,
      );
    },
  });
}

/** Resend's response is the same shape as the status poll — apply it straight to the cache. */
export function useResendTelegramCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TelegramResendInput) => authApi.resendTelegramCode(input),
    onSuccess: (response, variables) => {
      queryClient.setQueryData(telegramSessionQueryKey(variables.sessionId), response);
    },
  });
}

export function useCompleteTelegramProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TelegramCompleteInput) => authApi.completeTelegramProfile(input),
    onSuccess: (response) => {
      if (response.status === "CONSUMED") {
        queryClient.setQueryData(meQueryKey, response.user);
      }
    },
  });
}

export function useConfirmTelegramLink() {
  return useMutation({
    mutationFn: (input: TelegramLinkConfirmInput) => authApi.confirmTelegramLink(input),
  });
}

