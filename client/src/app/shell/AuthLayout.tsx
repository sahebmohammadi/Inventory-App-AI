import { Outlet } from "react-router";

/** Chrome-free shell for sign-in and the account gate screens — no nav, no account control. */
export function AuthLayout() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <main className="flex flex-1 flex-col p-4">
        <Outlet />
      </main>
    </div>
  );
}
