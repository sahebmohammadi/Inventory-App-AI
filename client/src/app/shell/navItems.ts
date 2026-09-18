import {
  Archive,
  ArrowLeftRight,
  FolderTree,
  LayoutDashboard,
  Package,
  Settings,
  Truck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { APP_PATHS } from "@/lib/appPaths";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

/** The shell's navigation, in PRD §7 order. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: APP_PATHS.dashboard, label: "Dashboard", icon: LayoutDashboard },
  { to: APP_PATHS.products, label: "Products", icon: Package },
  { to: APP_PATHS.categories, label: "Categories", icon: FolderTree },
  { to: APP_PATHS.suppliers, label: "Suppliers", icon: Truck },
  { to: APP_PATHS.movements, label: "Stock Movements", icon: ArrowLeftRight },
  { to: APP_PATHS.archived, label: "Archived", icon: Archive },
  { to: APP_PATHS.users, label: "Users", icon: Users, adminOnly: true },
  { to: APP_PATHS.settings, label: "Settings", icon: Settings, adminOnly: true },
];

export const ADMIN_NAV_ITEM_COUNT = NAV_ITEMS.filter((item) => item.adminOnly).length;
