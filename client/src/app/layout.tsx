import { Outlet } from "react-router";

/** Empty shell for now — no nav items until the first feature pages exist. */
export function Layout() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b p-4">
        <span className="font-semibold">Inventory Manager</span>
      </header>
      <main className="flex-1 p-4">
        <Outlet />
      </main>
    </div>
  );
}
