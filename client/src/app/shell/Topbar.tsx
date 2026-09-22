import { Link } from "react-router";

import { ThemeToggle } from "@/components/ThemeToggle";
import { AccountMenu } from "@/features/auth/components/AccountMenu";
import { APP_PATHS } from "@/lib/appPaths";

import { MobileNavDrawer } from "./MobileNavDrawer";

export function Topbar() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 md:px-4">
      <MobileNavDrawer />
      <Link to={APP_PATHS.dashboard} className="font-semibold outline-none focus-visible:underline md:hidden">
        Inventory Manager
      </Link>
      <div className="ml-auto flex items-center gap-1">
        {/* On desktop the toggle lives in the sidebar footer instead. */}
        <ThemeToggle className="md:hidden" />
        <AccountMenu />
      </div>
    </header>
  );
}
