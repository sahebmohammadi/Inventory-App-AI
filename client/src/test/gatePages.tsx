import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { RouteObject } from "react-router";
import { onTestFinished } from "vitest";

import { settingsQueryKey } from "@/features/settings/hooks";
import { server } from "@/mocks/server";
import { mockSettings } from "@/mocks/settingsHandlers";

/**
 * Renders one page at `path` among stub landing screens, so tests can assert where it navigates.
 * `routes` replace or add to the stubs; `initialEntry` opens the page with a query string.
 * Settings start cached from the mock, as the app shell's prefetch leaves them;
 * `prefetchSettings: false` leaves the page to load them itself.
 */
export function renderGatePage(
  path: string,
  element: React.ReactNode,
  options: { initialEntry?: string; routes?: RouteObject[]; prefetchSettings?: boolean } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (options.prefetchSettings !== false) queryClient.setQueryData(settingsQueryKey, mockSettings());
  const routes = options.routes ?? [];
  const stubs = ["/login", "/verify-email", "/change-password", "/rejected", "/pending", "/app/dashboard"]
    .filter((stubPath) => stubPath !== path && !routes.some((route) => route.path === stubPath))
    .map((stubPath) => ({ path: stubPath, element: <p>Stub {stubPath}</p> }));
  const router = createMemoryRouter([{ path, element }, ...routes, ...stubs], {
    initialEntries: [options.initialEntry ?? path],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Records, in order, the pathname of every mock API request ending in `suffix` (`""` for all). */
export function trackRequests(suffix: string): string[] {
  const seen: string[] = [];
  const onRequest = ({ request }: { request: Request }) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith(suffix)) seen.push(pathname);
  };
  server.events.on("request:start", onRequest);
  onTestFinished(() => server.events.removeListener("request:start", onRequest));
  return seen;
}
