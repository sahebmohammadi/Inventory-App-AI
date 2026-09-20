import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { RouteObject } from "react-router";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { trackRequests } from "@/test/gatePages";

import { NoAccessBoundary } from "./guards/NoAccessBoundary";
import { createAppRoutes } from "./router";

const user = userEvent.setup({ pointerEventsCheck: 0 });

/** Every route in the tree that hands its children to `NoAccessBoundary`. */
function findGatedGroups(routes: RouteObject[]): RouteObject[] {
  return routes.flatMap((route) => [
    ...(route.ErrorBoundary === NoAccessBoundary ? [route] : []),
    ...findGatedGroups(route.children ?? []),
  ]);
}

/** Mounts the real, guarded route tree at `initialEntry`. */
function renderApp(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(createAppRoutes(queryClient), {
    initialEntries: [initialEntry],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function currentUrl(router: ReturnType<typeof renderApp>) {
  const { pathname, search } = router.state.location;
  return `${pathname}${search}`;
}

async function expectUrl(router: ReturnType<typeof renderApp>, url: string) {
  await waitFor(() => expect(currentUrl(router)).toBe(url));
}

/** Seeds a signed-in Account; defaults to an ACTIVE, verified STAFF member. */
function signIn(overrides: Partial<Parameters<typeof seedMockAccount>[0]> = {}) {
  return seedMockAccount({
    displayName: "Sam Staff",
    email: "sam@example.com",
    signedIn: true,
    ...overrides,
  });
}

describe("route guards — Guest", () => {
  it("sends a Guest on an app page to sign in, remembering where they were headed", async () => {
    const router = renderApp("/app/dashboard");
    await expectUrl(router, "/login?next=%2Fapp%2Fdashboard");
    expect(await screen.findByText("Sign in", { selector: "[data-slot=card-title]" })).toBeVisible();
  });

  it("returns a Guest to the deep link after signing in", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", password: "Passw0rd!!" });
    const router = renderApp("/app/products?search=bolt");
    await expectUrl(router, "/login?next=%2Fapp%2Fproducts%3Fsearch%3Dbolt");

    await user.type(await screen.findByLabelText(/^email$/i, { selector: "input" }), "sam@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "Passw0rd!!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await expectUrl(router, "/app/products?search=bolt");
    expect(await screen.findByRole("heading", { name: "Products" })).toBeVisible();
  });

  it("guards unknown addresses too", async () => {
    const router = renderApp("/nope");
    await expectUrl(router, "/login?next=%2Fnope");
  });

  it("sends a Guest on a Gate screen to sign in", async () => {
    const router = renderApp("/pending");
    await expectUrl(router, "/login?next=%2Fpending");
  });

  it("lets a Guest open emailed links", async () => {
    const verifyRouter = renderApp("/verify-email?token=abc");
    expect(await screen.findByText("Verify your email")).toBeVisible();
    expect(currentUrl(verifyRouter)).toBe("/verify-email?token=abc");
  });

  it("lets a Guest open the password reset link", async () => {
    const router = renderApp("/reset-password?token=abc");
    await waitFor(() => expect(router.state.navigation.state).toBe("idle"));
    expect(router.state.location.pathname).toBe("/reset-password");
  });

  it("asks the server once, without reloading, when a Guest opens /login", async () => {
    const meCalls = trackRequests("/auth/me");
    const refreshCalls = trackRequests("/auth/refresh");
    const router = renderApp("/login");

    expect(await screen.findByLabelText(/^email$/i, { selector: "input" })).toBeVisible();
    expect(currentUrl(router)).toBe("/login");
    expect(meCalls).toHaveLength(1);
    expect(refreshCalls).toHaveLength(1);
  });
});

describe("route guards — signed in", () => {
  it("forwards the bare address to the dashboard", async () => {
    signIn();
    const router = renderApp("/");
    await expectUrl(router, "/app/dashboard");
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  it("forwards /app to the dashboard", async () => {
    signIn();
    const router = renderApp("/app");
    await expectUrl(router, "/app/dashboard");
  });

  it("keeps a signed-in person off the sign-in pages", async () => {
    signIn();
    const router = renderApp("/login");
    await expectUrl(router, "/app/dashboard");
  });

  it("keeps a signed-in person off the register page", async () => {
    signIn();
    const router = renderApp("/register");
    await expectUrl(router, "/app/dashboard");
  });

  it("sends a pending Account from the sign-in page to its Gate screen", async () => {
    signIn({ status: "PENDING" });
    const router = renderApp("/login");
    await expectUrl(router, "/pending");
  });

  it("sends a pending Account from an app page to its Gate screen", async () => {
    signIn({ status: "PENDING" });
    const router = renderApp("/app/products");
    await expectUrl(router, "/pending");
    expect(await screen.findByText("Waiting for approval")).toBeVisible();
  });

  it("sends an unverified Account from an app page to verify its email", async () => {
    signIn({ emailVerified: false, status: "PENDING" });
    const router = renderApp("/app/products");
    await expectUrl(router, "/verify-email");
  });
});

describe("route guards — permission-gated pages", () => {
  it.each(["/app/users", "/app/settings"])(
    "tells a Role without the permission it has no access to %s, keeping the address",
    async (path) => {
      signIn({ role: "STAFF" });
      const router = renderApp(path);

      expect(
        await screen.findByRole("heading", { name: "You don't have access to this page" }),
      ).toBeVisible();
      expect(currentUrl(router)).toBe(path);
    },
  );

  it("lets a Role holding the permission in", async () => {
    signIn({ role: "ADMIN" });
    renderApp("/app/settings");
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeVisible();
  });

  /*
   * The group is a `NoAccessBoundary` with no loader of its own, so a page added to it is only
   * guarded if it brings its own. Placement inside the group looks like protection; this is what
   * makes that true.
   */
  it("gives every page under NoAccessBoundary its own permission loader", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const gatedGroups = findGatedGroups(createAppRoutes(queryClient));

    expect(gatedGroups.length).toBeGreaterThan(0);
    for (const group of gatedGroups) {
      for (const child of group.children ?? []) {
        expect(child.loader, `${String(child.path)} has no permission loader`).toBeDefined();
      }
    }
  });
});
