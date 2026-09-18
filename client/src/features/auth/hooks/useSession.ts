import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput } from "@inventory/shared";

import * as authApi from "../api";
import { meQueryKey } from "./queryKeys";

/** The one definition of "who am I?", shared by `useMe` and the route guards. */
export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: authApi.me,
  retry: false,
});

export function useMe(options: { refetchInterval?: number } = {}) {
  return useQuery({ ...meQueryOptions, refetchInterval: options.refetchInterval });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => authApi.register(input),
    onSuccess: ({ user }) => {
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
