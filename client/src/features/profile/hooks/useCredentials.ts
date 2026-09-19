import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CredentialMethod, ProfilePatchInput, SetPasswordInput, User } from "@inventory/shared";

import { meQueryKey } from "@/features/auth/hooks";

import * as profileApi from "../api";

/** Every profile change answers with the updated Account; it replaces the "who am I?" cache. */
function useAccountMutation<TInput>(mutationFn: (input: TInput) => Promise<User>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}

export function useUpdateProfile() {
  return useAccountMutation((input: ProfilePatchInput) => profileApi.updateProfile(input));
}

export function useSetPassword() {
  return useAccountMutation((input: SetPasswordInput) => profileApi.setPassword(input));
}

export function useRemoveCredential() {
  return useAccountMutation((method: CredentialMethod) => profileApi.removeCredential(method));
}

export function useStartTelegramLink() {
  return useMutation({ mutationFn: profileApi.startTelegramLink });
}
