import type { UserListParams } from "../api";

export const usersQueryKey = ["users"] as const;

export const userListQueryKey = (params: UserListParams) =>
  [...usersQueryKey, "list", params] as const;

/** Its own key, not a list key: the badge must survive every filter the page is showing. */
export const pendingCountQueryKey = [...usersQueryKey, "pending-count"] as const;
