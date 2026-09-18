import { Link, Outlet } from "react-router";

import { DASHBOARD_PATH } from "./dashboardIndex";
import { SidebarNav } from "./SidebarNav";
import { Topbar } from "./Topbar";

/**
 * The signed-in shell: a sidebar that collapses into the topbar's drawer below `md`.
 * Route guarding is deliberately not done here — it lands with its own task.
 */
export function AppLayout() {
  return (
    <div className="flex min-h-svh w-full bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
          <Link to={DASHBOARD_PATH} className="font-semibold outline-none focus-visible:underline">
            Inventory Manager
          </Link>
        </div>
        <SidebarNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex flex-1 flex-col p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
