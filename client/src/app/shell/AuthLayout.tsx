import { Outlet } from "react-router";

import { ThemeToggle } from "@/components/ThemeToggle";

/** Chrome-free shell for sign-in and the account gate screens — no nav, no account control. */
export function AuthLayout() {
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      <ThemeToggle className="absolute top-3 right-3" />
      <main className="flex flex-1 flex-col p-4">
        <Outlet />
      </main>
    </div>
  );
}
