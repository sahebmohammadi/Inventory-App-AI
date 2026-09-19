import { can } from "@inventory/shared";
import type { Permission } from "@inventory/shared";

import { useMe } from "./useSession";

/** Whether the signed-in Account's Role grants `permission` — the client's only access check. */
export function useCan(permission: Permission): boolean {
  const me = useMe();
  return me.data ? can(me.data.role, permission) : false;
}
