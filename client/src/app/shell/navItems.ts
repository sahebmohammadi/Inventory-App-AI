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

import { DASHBOARD_PATH } from "./dashboardIndex";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

/** The shell's navigation, in PRD §7 order. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: DASHBOARD_PATH, label: "Dashboard", icon: LayoutDashboard },
  { to: "/products", label: "Products", icon: Package },
  { to: "/categories", label: "Categories", icon: FolderTree },
  { to: "/suppliers", label: "Suppliers", icon: Truck },
  { to: "/movements", label: "Stock Movements", icon: ArrowLeftRight },
  { to: "/archived", label: "Archived", icon: Archive },
  { to: "/users", label: "Users", icon: Users, adminOnly: true },
  { to: "/settings", label: "Settings", icon: Settings, adminOnly: true },
];

export const ADMIN_NAV_ITEM_COUNT = NAV_ITEMS.filter((item) => item.adminOnly).length;
