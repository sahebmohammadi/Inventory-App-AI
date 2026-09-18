import { cn } from "cn";
import { NavLink } from "react-router";

import { Badge } from "@/components/ui/badge";

import type { NavItem } from "./navItems";

/**
 * `badgeCount` is left undefined until Task 3 supplies the real pending-user count;
 * an undefined count renders no badge at all.
 */
export function SidebarNavLink({ item, badgeCount }: { item: NavItem; badgeCount?: number }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors outline-none",
          "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          "focus-visible:ring-3 focus-visible:ring-sidebar-ring/50",
          isActive && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
        )
      }
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 truncate">{item.label}</span>
      {badgeCount !== undefined && badgeCount > 0 && (
        <Badge>
          {badgeCount}
          <span className="sr-only"> pending</span>
        </Badge>
      )}
    </NavLink>
  );
}
