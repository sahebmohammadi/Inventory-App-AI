import { render, screen } from "@testing-library/react";
import { Users } from "lucide-react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { APP_PATHS } from "@/lib/appPaths";

import { SidebarNavLink } from "./SidebarNavLink";

const USERS_ITEM = { to: APP_PATHS.users, label: "Users", icon: Users } as const;

function renderLink(badgeCount?: number) {
  const router = createMemoryRouter(
    [{ path: "*", element: <SidebarNavLink item={USERS_ITEM} badgeCount={badgeCount} /> }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

describe("SidebarNavLink", () => {
  it("renders the pending badge when a count is supplied", () => {
    renderLink(3);

    const users = screen.getByRole("link", { name: /Users/ });
    expect(users).toHaveTextContent("3");
    expect(users).toHaveAccessibleName(/pending/);
  });

  it("renders no badge when the count is unknown, or zero", () => {
    renderLink();
    expect(screen.getByRole("link", { name: "Users" })).not.toHaveTextContent(/\d/);

    renderLink(0);
    for (const link of screen.getAllByRole("link", { name: "Users" })) {
      expect(link).not.toHaveTextContent(/\d/);
    }
  });
});
