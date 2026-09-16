import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { EmailVerifyInput, PatchEmailInput, User } from "@inventory/shared";

import * as authApi from "../api";
import { meQueryKey } from "./queryKeys";

export type VerifyEmailResult = { signedIn: true; user: User } | { signedIn: false };

/**
 * Verifies an emailed link, then refreshes the session if there is one, so the access token and
 * "me" reflect the now-verified Account. A failed refresh just means this device is signed out —
 * the link opened on another device is still a success.
 */
export function useVerifyEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: EmailVerifyInput): Promise<VerifyEmailResult> => {
      await authApi.verifyEmail(input);
      try {
        await authApi.refreshSession();
      } catch {
        return { signedIn: false };
      }
      const user = await authApi.me();
      queryClient.setQueryData(meQueryKey, user);
      return { signedIn: true, user };
    },
  });
}

export function useResendEmailVerification() {
  return useMutation({ mutationFn: authApi.resendEmailVerification });
}

export function useChangeEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PatchEmailInput) => authApi.changeEmail(input),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}
