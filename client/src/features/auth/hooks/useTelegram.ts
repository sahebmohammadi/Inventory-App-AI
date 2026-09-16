import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  TelegramCompleteInput,
  TelegramLinkConfirmInput,
  TelegramResendInput,
  TelegramSessionStatusResponse,
  TelegramVerifyInput,
} from "@inventory/shared";

import * as authApi from "../api";
import { meQueryKey, telegramSessionQueryKey } from "./queryKeys";

const POLLING_STATUSES = new Set(["AWAITING_START", "AWAITING_OTP"]);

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
