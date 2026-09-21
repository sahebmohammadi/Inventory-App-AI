import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { seedMockProducts } from "@/mocks/productHandlers";
import { renderGatePage } from "@/test/gatePages";

import { ArchivedPage } from "./ArchivedPage";

const user = userEvent.setup();
const archivedAt = "2026-08-01T10:00:00.000Z";

function renderArchived(role: "ADMIN" | "STAFF") {
  seedMockAccount({ displayName: "Archie Admin", email: "a@example.com", role, signedIn: true });
  return renderGatePage("/app/archived", <ArchivedPage />, { initialEntry: "/app/archived" });
}

const seed = () =>
  seedMockProducts([
    { title: "Hammer", quantity: 4, archivedAt, archivedBy: { _id: "u1", displayName: "Archie Admin" } },
    { title: "Saw", quantity: 0, archivedAt, archivedBy: { _id: "u1", displayName: "Archie Admin" } },
    { title: "Drill", quantity: 9 },
  ]);

describe("/archived", () => {
  it("lists only archived products, with who archived them", async () => {
    seed();
    renderArchived("STAFF");

    expect(await screen.findByText("Hammer")).toBeInTheDocument();
    expect(screen.getByText("Saw")).toBeInTheDocument();
    expect(screen.queryByText("Drill")).not.toBeInTheDocument();
    expect(screen.getAllByText("by Archie Admin")).toHaveLength(2);
  });

  it("searches by title", async () => {
    seed();
    renderArchived("STAFF");
    await screen.findByText("Hammer");

    await user.type(screen.getByRole("searchbox", { name: "Search archived products" }), "saw");

    await waitFor(() => expect(screen.queryByText("Hammer")).not.toBeInTheDocument());
    expect(screen.getByText("Saw")).toBeInTheDocument();
  });

  it("hides Restore from staff but keeps history", async () => {
    seed();
    renderArchived("STAFF");
    await screen.findByText("Hammer");
    // Permissions arrive with the session; give them time to (wrongly) show the button.
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(screen.queryByRole("button", { name: /^Restore/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Stock history of/ })).toHaveLength(2);
  });

  it("restores after a confirmation, and the product leaves the list", async () => {
    seed();
    renderArchived("ADMIN");
    const row = (await screen.findByText("Hammer")).closest("tr") as HTMLElement;

    await user.click(await within(row).findByRole("button", { name: "Restore Hammer" }));
    expect(screen.getByText("Restore “Hammer”?")).toBeInTheDocument();
    expect(screen.getByText("Hammer")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Restore" }));

    await waitFor(() => expect(screen.queryByText("Hammer")).not.toBeInTheDocument());
    expect(screen.getByText("Saw")).toBeInTheDocument();
  });

  it("says so when nothing is archived", async () => {
    seedMockProducts([{ title: "Drill", quantity: 9 }]);
    renderArchived("ADMIN");
    expect(await screen.findByText("No archived products.")).toBeInTheDocument();
  });
});
