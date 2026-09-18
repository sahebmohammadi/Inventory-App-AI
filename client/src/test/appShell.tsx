import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { RouteObject } from "react-router";

import { AppLayout } from "@/app/shell/AppLayout";

/**
 * Renders the signed-in shell around stub pages. Separate from `renderGatePage`, which
 * deliberately mounts a bare page with no layout around it.
 */
export function renderAppShell(
  options: { initialEntry?: string; routes?: RouteObject[] } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const children: RouteObject[] = [
    { path: "dashboard", element: <p>Stub dashboard</p> },
    { path: "products", element: <p>Stub products</p> },
    { path: "movements", element: <p>Stub movements</p> },
    { path: "profile", element: <p>Stub profile</p> },
    ...(options.routes ?? []),
  ];
  const router = createMemoryRouter(
    [
      { path: "/app", element: <AppLayout />, children },
      { path: "/login", element: <p>Stub /login</p> },
    ],
    { initialEntries: [options.initialEntry ?? "/app/dashboard"] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
