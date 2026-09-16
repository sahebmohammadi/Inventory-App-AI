import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { onTestFinished } from "vitest";

import { server } from "@/mocks/server";

/** Renders one page at `path` among stub landing screens, so tests can assert where it navigates. */
export function renderGatePage(path: string, element: React.ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const stubs = ["/login", "/verify-email", "/change-password", "/rejected", "/pending", "/home"]
    .filter((stubPath) => stubPath !== path)
    .map((stubPath) => ({ path: stubPath, element: <p>Stub {stubPath}</p> }));
  const router = createMemoryRouter([{ path, element }, ...stubs], { initialEntries: [path] });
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
