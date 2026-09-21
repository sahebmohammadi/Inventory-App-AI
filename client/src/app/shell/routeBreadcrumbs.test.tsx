import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { APP_PATHS } from "@/lib/appPaths";

import { crumb, RouteBreadcrumbs } from "./routeBreadcrumbs";

function renderTrailAt(initialEntry: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/app",
        handle: crumb("Dashboard", APP_PATHS.dashboard),
        element: (
          <>
            <RouteBreadcrumbs />
            <Outlet />
          </>
        ),
        children: [
          { path: "dashboard", element: <p>Stub dashboard</p> },
          { path: "products", handle: crumb("Products"), element: <p>Stub products</p> },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("RouteBreadcrumbs", () => {
  it("links back to the dashboard and marks the current page", () => {
    renderTrailAt("/app/products");

    const trail = screen.getByRole("navigation", { name: "breadcrumb" });
    expect(within(trail).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      APP_PATHS.dashboard,
    );
    expect(within(trail).getByText("Products")).toHaveAttribute("aria-current", "page");
  });

  it("shows the dashboard as the current page on the dashboard itself", () => {
    renderTrailAt("/app/dashboard");

    const trail = screen.getByRole("navigation", { name: "breadcrumb" });
    expect(within(trail).getByText("Dashboard")).toHaveAttribute("aria-current", "page");
  });

  it("navigates to the dashboard when its crumb is clicked", async () => {
    const router = renderTrailAt("/app/products");

    await userEvent.click(screen.getByRole("link", { name: "Dashboard" }));

    expect(router.state.location.pathname).toBe(APP_PATHS.dashboard);
    expect(screen.getByText("Stub dashboard")).toBeInTheDocument();
  });
});
