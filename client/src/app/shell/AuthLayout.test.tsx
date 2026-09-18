import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { trackRequests } from "@/test/gatePages";

import { AuthLayout } from "./AuthLayout";

describe("AuthLayout", () => {
  it("renders its page without any app chrome", () => {
    const sessionRequests = trackRequests("/auth/me");
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [{ element: <AuthLayout />, children: [{ path: "login", element: <p>Stub login</p> }] }],
      { initialEntries: ["/login"] },
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Stub login")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open navigation" })).not.toBeInTheDocument();
    expect(sessionRequests).toHaveLength(0);
  });
});
