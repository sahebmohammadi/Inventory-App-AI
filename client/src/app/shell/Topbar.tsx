import { Link } from "react-router";

import { AccountMenu } from "@/features/auth/components/AccountMenu";

import { DASHBOARD_PATH } from "./dashboardIndex";
import { MobileNavDrawer } from "./MobileNavDrawer";

export function Topbar() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 md:px-4">
      <MobileNavDrawer />
      <Link to={DASHBOARD_PATH} className="font-semibold outline-none focus-visible:underline md:hidden">
        Inventory Manager
      </Link>
      <div className="ml-auto">
        <AccountMenu />
      </div>
    </header>
  );
}
