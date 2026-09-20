import { can } from "@inventory/shared";

import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/auth/hooks";
import { usePendingUserCount } from "@/features/users/hooks";
import { APP_PATHS } from "@/lib/appPaths";

import { GATED_NAV_ITEM_COUNT, NAV_ITEMS } from "./navItems";
import { SidebarNavLink } from "./SidebarNavLink";

/**
 * Gated items are never rendered optimistically — until `useMe()` settles we hold their space
 * with skeletons rather than flash links the user may not be allowed to see. Which ones show
 * comes from the permission map, never from a Role read here (root CLAUDE.md rule 6).
 *
 * The pending-user count for PRD §7.13's badge is read here rather than passed in: both
 * `AppLayout` and `MobileNavDrawer` render this bare, and the hook stays disabled without
 * `users:manage`, so a Staff Account never fires a request it would only be refused.
 */
export function SidebarNav() {
  const meQuery = useMe();
  const role = meQuery.data?.role;
  const pendingUserCount = usePendingUserCount();
  const items = NAV_ITEMS.filter(
    (item) => !item.permission || (role !== undefined && can(role, item.permission)),
  );

  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto p-2">
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.to}>
            <SidebarNavLink
              item={item}
              badgeCount={item.to === APP_PATHS.users ? pendingUserCount.data : undefined}
            />
          </li>
        ))}
        {meQuery.isPending &&
          Array.from({ length: GATED_NAV_ITEM_COUNT }, (_, index) => (
            <li key={`gated-placeholder-${index}`} aria-hidden="true" className="px-2.5 py-2">
              <Skeleton className="h-4 w-full" />
            </li>
          ))}
      </ul>
    </nav>
  );
}
