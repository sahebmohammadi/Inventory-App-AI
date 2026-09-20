import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { User, UserPatchInput } from "@inventory/shared";

import { meQueryKey, useCan } from "@/features/auth/hooks";

import * as usersApi from "../api";
import type { UserListParams } from "../api";
import { pendingCountQueryKey, userListQueryKey, usersQueryKey } from "./queryKeys";

export function useUsers(params: UserListParams) {
  return useQuery({
    queryKey: userListQueryKey(params),
    queryFn: () => usersApi.listUsers(params),
    placeholderData: keepPreviousData,
  });
}

/**
 * How many Accounts are waiting for approval, for the sidebar badge and the toolbar chip. Asks
 * for a single row and reads `meta.total`, so it costs the same whatever the queue looks like.
 * Staff never fire it — the route would only answer 403.
 */
export function usePendingUserCount() {
  const canManageUsers = useCan("users:manage");
  return useQuery({
    queryKey: pendingCountQueryKey,
    queryFn: () => usersApi.listUsers({ status: "PENDING", limit: 1 }),
    select: (page) => page.meta.total,
    enabled: canManageUsers,
  });
}

/**
 * Every admin action can move a row between pages and change the pending count, so all user
 * queries refetch — `pendingCountQueryKey` sits under `usersQueryKey`, so one invalidation
 * covers both. Acting on your own Account also refreshes "who am I?": the shell and the route
 * guards read role and status from it.
 */
function useUserMutation<TVars, TResult>(
  mutationFn: (vars: TVars) => Promise<TResult>,
  targetIdOf: (vars: TVars) => string,
  { invalidatesList = true }: { invalidatesList?: boolean } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (_result, vars) => {
      const me = queryClient.getQueryData<User>(meQueryKey);
      if (invalidatesList) await queryClient.invalidateQueries({ queryKey: usersQueryKey });
      if (me && me._id === targetIdOf(vars)) {
        await queryClient.invalidateQueries({ queryKey: meQueryKey });
      }
    },
  });
}

export interface PatchUserVars {
  id: string;
  input: UserPatchInput;
}

/** Approve, reject, reinstate and change role all go through PATCH /users/:id. */
export function usePatchUser() {
  return useUserMutation(
    ({ id, input }: PatchUserVars) => usersApi.patchUser(id, input),
    ({ id }) => id,
  );
}

/**
 * Alone among these, it refetches no list. Nothing it changes is on screen, and a refetch would
 * be answered `403 PASSWORD_CHANGE_REQUIRED` when an admin issues one to themselves — sending
 * them to `/change-password` before they'd read the password, which is shown exactly once.
 */
export function useIssueTempPassword() {
  return useUserMutation((id: string) => usersApi.issueTempPassword(id), (id) => id, {
    invalidatesList: false,
  });
}

export function useVerifyManually() {
  return useUserMutation((id: string) => usersApi.verifyManually(id), (id) => id);
}

export function useResendVerification() {
  return useUserMutation((id: string) => usersApi.resendVerification(id), (id) => id);
}

export function useUnlinkTelegram() {
  return useUserMutation((id: string) => usersApi.unlinkTelegram(id), (id) => id);
}
