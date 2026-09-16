import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ChangePasswordInput, User } from "@inventory/shared";

import * as authApi from "../api";
import { meQueryKey } from "./queryKeys";

/**
 * Changes the password, then refreshes the session so the access token stops carrying the
 * forced-change state, and refetches "me" so the landing route reflects the Account as it is now.
 */
export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChangePasswordInput): Promise<User> => {
      await authApi.changePassword(input);
      await authApi.refreshSession();
      const user = await authApi.me();
      queryClient.setQueryData(meQueryKey, user);
      return user;
    },
  });
}
