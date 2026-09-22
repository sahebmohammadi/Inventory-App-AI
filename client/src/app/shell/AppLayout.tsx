import { Link, Outlet } from "react-router";

import { ThemeToggle } from "@/components/ThemeToggle";
import { APP_PATHS } from "@/lib/appPaths";

import { RouteBreadcrumbs } from "./routeBreadcrumbs";
import { SidebarNav } from "./SidebarNav";
import { Topbar } from "./Topbar";

/**
 * The signed-in shell: a sidebar that collapses into the topbar's drawer below `md`.
 * Who may reach it is decided by the route guards in `app/router.tsx`, not here.
 */
export function AppLayout() {
  return (
    <div className="fixed inset-0 flex overflow-hidden bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
          <Link to={APP_PATHS.dashboard} className="font-semibold outline-none focus-visible:underline">
            Inventory Manager
          </Link>
        </div>
        <SidebarNav />
        <div className="flex shrink-0 items-center justify-between border-t border-sidebar-border px-4 py-2">
          <span className="text-sm text-muted-foreground">Theme</span>
          <ThemeToggle />
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 md:p-6">
          <RouteBreadcrumbs className="mb-4" />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
