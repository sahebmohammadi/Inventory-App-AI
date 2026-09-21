import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { seedMockMovements, seedMockProducts } from "@/mocks/productHandlers";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { MovementsPage } from "./MovementsPage";

const user = userEvent.setup();
const ann = { _id: "a".repeat(23) + "1", displayName: "Ann Author" };
const bob = { _id: "a".repeat(23) + "2", displayName: "Bob Builder" };

function seed() {
  const products = seedMockProducts([
    { title: "Hammer", sku: "HAM-1", quantity: 6, costPrice: 4, salePrice: 10 },
    { title: "Saw", sku: "SAW-1", quantity: 0, costPrice: 8, salePrice: 20, archivedAt: "2026-08-01T00:00:00.000Z" },
  ]);
  const hammer = products[0] as { _id: string };
  const saw = products[1] as { _id: string };
  seedMockMovements([
    { productId: hammer._id, type: "RECEIVE", delta: 10, quantityAfter: 10, by: ann, createdAt: "2026-06-01T12:00:00.000Z" },
    { productId: hammer._id, type: "SHIP", delta: -3, quantityAfter: 7, by: bob, createdAt: "2026-06-02T12:00:00.000Z" },
    { productId: hammer._id, type: "ADJUSTMENT", delta: -1, quantityAfter: 6, reason: "Damaged", by: ann, createdAt: "2026-06-03T12:00:00.000Z" },
    { productId: saw._id, type: "RECEIVE", delta: 2, quantityAfter: 2, by: ann, createdAt: "2026-06-04T12:00:00.000Z" },
  ]);
  return { hammer: hammer._id, saw: saw._id };
}

function renderLedger(entry = "/app/movements") {
  seedMockAccount({ displayName: "Reader", email: "r@example.com", role: "STAFF", signedIn: true });
  return renderGatePage("/app/movements", <MovementsPage />, { initialEntry: entry });
}

const totalOf = (label: string) => {
  const term = screen.getByText(label);
  return term.nextElementSibling?.textContent;
};

describe("/movements", () => {
  it("lists newest first with product, SKU, signed change, balance, snapshots, value and the acting user", async () => {
    seed();
    renderLedger();

    const rows = await screen.findAllByRole("row");
    const first = within(rows[1] as HTMLElement);
    expect(first.getByText("Saw")).toBeInTheDocument();
    expect(first.getByText("SAW-1")).toBeInTheDocument();
    expect(first.getByText("+2")).toBeInTheDocument();
    expect(first.getByText("Ann Author")).toBeInTheDocument();

    const damaged = within(rows[2] as HTMLElement);
    expect(damaged.getByText("Adjustment")).toBeInTheDocument();
    expect(damaged.getByText("-1")).toBeInTheDocument();
    expect(damaged.getByText("Damaged")).toBeInTheDocument();
    expect(damaged.getByText("-$4.00")).toBeInTheDocument();
  });

  it("shows the totals for the whole filter", async () => {
    seed();
    renderLedger();
    await screen.findAllByRole("row");

    expect(totalOf("Units in")).toBe("12");
    expect(totalOf("Units out")).toBe("4");
    expect(totalOf("Inbound value")).toBe("$56.00");
    expect(totalOf("Income")).toBe("$30.00");
  });

  it("filters by type, and the totals follow the filter", async () => {
    seed();
    renderLedger();
    await screen.findAllByRole("row");

    await user.selectOptions(screen.getByRole("combobox", { name: "Type" }), "SHIP");

    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2));
    expect(totalOf("Units out")).toBe("3");
    expect(totalOf("Income")).toBe("$30.00");
  });

  it("offers only people who wrote a movement in the user filter, and filters by them", async () => {
    seed();
    renderLedger();
    await screen.findAllByRole("row");

    const select = screen.getByRole("combobox", { name: "User" });
    await within(select).findByRole("option", { name: "Bob Builder" });
    await user.selectOptions(select, "Bob Builder");

    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2));
    expect(screen.getByText("Bob Builder", { selector: "td" })).toBeInTheDocument();
  });

  it("reads its filters from the URL, naming an archived product from a deep link", async () => {
    const { saw } = seed();
    renderLedger(`/app/movements?product=${saw}`);

    expect(await screen.findByText("Saw · SAW-1")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2));

    await user.click(screen.getByRole("button", { name: "Clear product filter" }));
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(5));
  });

  it("picks a product by searching for it", async () => {
    seed();
    renderLedger();
    await screen.findAllByRole("row");

    await user.type(screen.getByRole("searchbox", { name: "Filter by product" }), "ham");
    await user.click(await screen.findByRole("button", { name: /Hammer/ }));

    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(4));
  });

  it("applies the picked days as whole local days", async () => {
    seed();
    renderLedger("/app/movements?from=2026-06-02&to=2026-06-03");

    // 2 and 3 June only: the SHIP and the ADJUSTMENT (plus the header row).
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(3));
    expect(screen.queryByText("+10")).not.toBeInTheDocument();
  });

  it("warns and sends no request when From is after To", async () => {
    seed();
    const seen = trackRequests("/movements");
    renderLedger("/app/movements?from=2026-06-05&to=2026-06-01");

    expect(await screen.findByRole("alert")).toHaveTextContent("“From” date is after the “To” date");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(seen).toHaveLength(0);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says so when the filter matches nothing, and clears it", async () => {
    seed();
    renderLedger("/app/movements?from=2030-01-01");

    expect(await screen.findByText("No movements match these filters.")).toBeInTheDocument();
    expect(totalOf("Units in")).toBe("0");
    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[0] as HTMLElement);
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(5));
  });
});
