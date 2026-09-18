import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/auth/hooks";
import { APP_PATHS } from "@/lib/appPaths";

import { ADMIN_NAV_ITEM_COUNT, NAV_ITEMS } from "./navItems";
import { SidebarNavLink } from "./SidebarNavLink";

/**
 * Admin-only items are never rendered optimistically — until `useMe()` settles we hold
 * their space with skeletons rather than flash links the user may not be allowed to see.
 *
 * `pendingUserCount` is the seam for PRD §7's "Users with a pending badge". No endpoint
 * returns that count until Task 3, so nothing passes it yet.
 */
export function SidebarNav({ pendingUserCount }: { pendingUserCount?: number }) {
  const meQuery = useMe();
  const isAdmin = meQuery.data?.role === "ADMIN";
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto p-2">
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.to}>
            <SidebarNavLink
              item={item}
              badgeCount={item.to === APP_PATHS.users ? pendingUserCount : undefined}
            />
          </li>
        ))}
        {meQuery.isPending &&
          Array.from({ length: ADMIN_NAV_ITEM_COUNT }, (_, index) => (
            <li key={`admin-placeholder-${index}`} aria-hidden="true" className="px-2.5 py-2">
              <Skeleton className="h-4 w-full" />
            </li>
          ))}
      </ul>
    </nav>
  );
}
