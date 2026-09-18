import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { renderAppShell } from "@/test/appShell";

import { DashboardIndexRedirect } from "./dashboardIndex";

const user = userEvent.setup({ pointerEventsCheck: 0 });

describe("AppLayout", () => {
  it("forwards the bare index route on to /dashboard", async () => {
    const router = renderAppShell({
      initialEntry: "/",
      routes: [DashboardIndexRedirect],
    });

    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
    expect(await screen.findByText("Stub dashboard")).toBeInTheDocument();
  });

  it("offers a login link when signed out", async () => {
    renderAppShell();

    expect(await screen.findByRole("link", { name: /Login/ })).toHaveAttribute("href", "/login");
  });

  it("shows the account menu with profile and sign-out when signed in", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
    renderAppShell();

    await user.click(await screen.findByRole("button", { name: /Sam Staff/ }));

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("sam@example.com")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Profile/ })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(within(menu).getByRole("menuitem", { name: /Sign out/ })).toBeInTheDocument();
  });

  it("signs out to the login screen", async () => {
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
    const router = renderAppShell();

    await user.click(await screen.findByRole("button", { name: /Sam Staff/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Sign out/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  });

  describe("mobile drawer", () => {
    it("opens with the nav inside and closes on Escape, restoring focus", async () => {
      seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
      renderAppShell();

      const toggle = await screen.findByRole("button", { name: "Open navigation" });
      await user.click(toggle);

      const drawer = await screen.findByRole("dialog");
      expect(within(drawer).getByRole("link", { name: "Products" })).toBeInTheDocument();

      await user.keyboard("{Escape}");

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(toggle).toHaveFocus();
    });

    it("closes when the backdrop is clicked", async () => {
      seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
      renderAppShell();

      await user.click(await screen.findByRole("button", { name: "Open navigation" }));
      await screen.findByRole("dialog");

      const overlay = document.querySelector('[data-slot="sheet-overlay"]');
      expect(overlay).not.toBeNull();
      await user.click(overlay as Element);

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("closes after navigating from inside the drawer", async () => {
      seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com", signedIn: true });
      const router = renderAppShell();

      await user.click(await screen.findByRole("button", { name: "Open navigation" }));
      const drawer = await screen.findByRole("dialog");
      await user.click(within(drawer).getByRole("link", { name: "Products" }));

      await waitFor(() => expect(router.state.location.pathname).toBe("/products"));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Stub products")).toBeInTheDocument();
    });
  });
});
