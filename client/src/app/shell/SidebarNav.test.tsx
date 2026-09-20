import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { trackRequests } from "@/test/gatePages";

import { SidebarNav } from "./SidebarNav";

const STAFF_LABELS = [
  "Dashboard",
  "Products",
  "Categories",
  "Suppliers",
  "Stock Movements",
  "Archived",
];
const GATED_LABELS = ["Users", "Settings"];

function renderNav(options: { initialEntry?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <SidebarNav /> }], {
    initialEntries: [options.initialEntry ?? "/"],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("SidebarNav", () => {
  it("shows every PRD nav item to an admin", async () => {
    seedMockAccount({
      displayName: "Ada Admin",
      email: "ada@example.com",
      role: "ADMIN",
      signedIn: true,
    });
    renderNav();

    for (const label of [...STAFF_LABELS, ...GATED_LABELS]) {
      expect(await screen.findByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("hides items whose permission staff don't hold", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
    renderNav();

    expect(await screen.findByRole("link", { name: "Products" })).toBeInTheDocument();
    for (const label of STAFF_LABELS) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    for (const label of GATED_LABELS) {
      expect(screen.queryByRole("link", { name: label })).not.toBeInTheDocument();
    }
  });

  it("holds gated items back until the session resolves", async () => {
    seedMockAccount({
      displayName: "Ada Admin",
      email: "ada@example.com",
      role: "ADMIN",
      signedIn: true,
    });
    server.use(
      http.get("*/api/auth/me", async () => {
        await delay(50);
        return HttpResponse.json({
          data: {
            _id: "1",
            displayName: "Ada Admin",
            email: "ada@example.com",
            emailVerified: true,
            hasPassword: true,
            role: "ADMIN",
            status: "ACTIVE",
            mustChangePassword: false,
            statusChangedAt: null,
            lastLoginAt: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
      }),
    );
    renderNav();

    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();

    expect(await screen.findByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
  });

  it("badges Users with the number of accounts waiting for approval", async () => {
    seedMockAccount({
      displayName: "Ada Admin",
      email: "ada@example.com",
      role: "ADMIN",
      signedIn: true,
    });
    seedMockAccount({ displayName: "Piper Pending", email: "piper@example.com", status: "PENDING" });
    seedMockAccount({ displayName: "Percy Pending", email: "percy@example.com", status: "PENDING" });
    renderNav();

    const users = await screen.findByRole("link", { name: /Users/ });
    // The count arrives on its own request, a moment after the link it sits on.
    await waitFor(() => expect(users).toHaveTextContent(/2\s*pending/));
  });

  it("asks for no pending count when staff can't manage users", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
    const seen = trackRequests("/api/users");
    renderNav();

    await screen.findByRole("link", { name: "Dashboard" });
    expect(seen).toEqual([]);
  });

  it("marks only the matching item as the current page", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
    renderNav({ initialEntry: "/app/products" });

    const products = await screen.findByRole("link", { name: "Products" });
    expect(products).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });
});
