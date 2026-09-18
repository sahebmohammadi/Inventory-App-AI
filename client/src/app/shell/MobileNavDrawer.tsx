import { useState } from "react";
import { Menu } from "lucide-react";
import { useLocation } from "react-router";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { SidebarNav } from "./SidebarNav";

/**
 * The drawer is open only while the route it was opened on is still current, so any
 * navigation closes it — including programmatic ones, and without an effect. Escape and
 * backdrop dismissal come from the underlying Radix dialog.
 */
export function MobileNavDrawer() {
  const { pathname } = useLocation();
  const [openedOnPath, setOpenedOnPath] = useState<string | null>(null);
  const isOpen = openedOnPath === pathname;

  return (
    <Sheet open={isOpen} onOpenChange={(next) => setOpenedOnPath(next ? pathname : null)}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        aria-describedby={undefined}
        className="w-72 bg-sidebar p-0 text-sidebar-foreground"
      >
        <SheetHeader className="border-b border-sidebar-border">
          <SheetTitle>Inventory Manager</SheetTitle>
        </SheetHeader>
        <SidebarNav />
      </SheetContent>
    </Sheet>
  );
}
