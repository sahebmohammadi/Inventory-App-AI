import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { setMockDashboardFailing } from "@/mocks/dashboardHandlers";
import { seedMockMovements, seedMockProducts } from "@/mocks/productHandlers";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { DashboardPage } from "./DashboardPage";

const user = userEvent.setup();
const ann = { _id: "a".repeat(23) + "1", displayName: "Ann Author" };

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function seed() {
  const products = seedMockProducts([
    { title: "Hammer", sku: "HAM-1", quantity: 6, costPrice: 4, salePrice: 10 },
    { title: "Saw", sku: "SAW-1", quantity: 0, costPrice: 8, salePrice: 20 },
    { title: "Drill", sku: "DRL-1", quantity: 40, costPrice: 50, salePrice: 90 },
    { title: "Old", sku: "OLD-1", quantity: 0, archivedAt: "2026-01-02T00:00:00.000Z" },
  ]);
  const hammer = (products[0] as { _id: string })._id;
  seedMockMovements([
    { productId: hammer, type: "RECEIVE", delta: 10, quantityAfter: 10, by: ann, createdAt: daysAgo(3) },
    { productId: hammer, type: "SHIP", delta: -3, quantityAfter: 7, by: ann, createdAt: daysAgo(2) },
    { productId: hammer, type: "ADJUSTMENT", delta: -1, quantityAfter: 6, reason: "Damaged", by: ann, createdAt: daysAgo(1) },
    // Outside the default 30 days.
    { productId: hammer, type: "SHIP", delta: -2, quantityAfter: 4, by: ann, createdAt: daysAgo(60) },
  ]);
}

function renderDashboard(entry = "/app/dashboard") {
  seedMockAccount({ displayName: "Reader", email: "r@example.com", role: "STAFF", signedIn: true });
  return renderGatePage("/app/dashboard", <DashboardPage />, { initialEntry: entry });
}

const kpi = async (label: string) => {
  const term = await screen.findByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent;
};

describe("/dashboard", () => {
  it("shows current stock and the last 30 days' money", async () => {
    seed();
    renderDashboard();

    await waitFor(async () => expect(await kpi("Active products")).toBe("3"));
    expect(await kpi("Stock value")).toBe("$2,024.00");
    expect(await kpi("Low stock")).toBe("1");
    expect(await kpi("Out of stock")).toBe("1");
    expect(await kpi("Inbound value")).toBe("$40.00");
    expect(await kpi("Income")).toBe("$30.00");
    expect(await kpi("COGS")).toBe("$12.00");
    expect(await kpi("Gross profit")).toBe("$18.00");
  });

  it("charts in against out, in units or at cost", async () => {
    seed();
    renderDashboard();

    const table = await screen.findByRole("table", { name: "Stock in vs out by day" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(31));
    expect(within(table).getByRole("cell", { name: "10" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Value" }));

    // Each measure has its own panel, so the value table is a new element.
    const valueTable = await screen.findByRole("table", { name: "Stock in vs out by day" });
    await waitFor(() => expect(within(valueTable).getByRole("cell", { name: "$40.00" })).toBeInTheDocument());
  });

  it("lists stock alerts out of stock first, linking to the products", async () => {
    seed();
    renderDashboard();

    const alerts = await screen.findByRole("region", { name: "Stock alerts" });
    const rows = await within(alerts).findAllByRole("row");
    expect(within(rows[1] as HTMLElement).getByText("Saw")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("Out of stock")).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText("Hammer")).toBeInTheDocument();
    expect(within(alerts).queryByText("Old")).not.toBeInTheDocument();
    expect(within(alerts).getByRole("link", { name: "Saw" })).toHaveAttribute("href", "/app/products?search=SAW-1");
    expect(within(alerts).getByRole("link", { name: "View low stock" })).toHaveAttribute(
      "href",
      "/app/products?stockStatus=low_stock",
    );
    expect(within(alerts).getByRole("link", { name: "View out of stock" })).toHaveAttribute(
      "href",
      "/app/products?stockStatus=out_of_stock",
    );
  });

  it("shows the latest movements with who made them", async () => {
    seed();
    renderDashboard();

    const feed = await screen.findByRole("region", { name: "Recent movements" });
    const first = (await within(feed).findAllByRole("listitem"))[0] as HTMLElement;
    expect(within(first).getByText("Adjustment")).toBeInTheDocument();
    expect(within(first).getByText("Hammer")).toBeInTheDocument();
    expect(within(first).getByText(/Ann Author/)).toBeInTheDocument();
    expect(within(feed).getByRole("link", { name: "View all movements" })).toHaveAttribute("href", "/app/movements");
  });

  it("keeps the range in the URL", async () => {
    seed();
    const router = renderDashboard();
    await screen.findByText("Active products", { selector: "dt" });

    await chooseOption(user, screen.getByRole("combobox", { name: "Date range" }), "7 days");

    await waitFor(() => expect(router.state.location.search).toBe("?range=7d"));
  });

  it("reports all time from the first movement", async () => {
    seed();
    const router = renderDashboard();
    await screen.findByText("Active products", { selector: "dt" });

    await chooseOption(user, screen.getByRole("combobox", { name: "Date range" }), "All time");

    await waitFor(() => expect(router.state.location.search).toBe("?range=all"));
    await waitFor(async () => expect(await kpi("Income")).toBe("$50.00"));
    expect(await kpi("COGS")).toBe("$20.00");
    expect(screen.getByRole("region", { name: "All time" })).toBeInTheDocument();
    // Sixty days of history: weekly buckets.
    expect(await screen.findByRole("table", { name: "Stock in vs out by week" })).toBeInTheDocument();
  });

  it("explains a backwards custom range and sends nothing for it", async () => {
    seed();
    const summaries = trackRequests("/dashboard/summary");
    renderDashboard("/app/dashboard?range=custom&from=2026-06-10&to=2026-06-01");

    expect(await screen.findByText("The range ends before it starts.")).toBeInTheDocument();
    expect(summaries).toHaveLength(0);
  });

  it("reports a custom range from the URL", async () => {
    seed();
    renderDashboard("/app/dashboard?range=custom&from=2026-06-01&to=2026-06-30");

    expect(await screen.findByRole("button", { name: "From: Jun 1, 2026" })).toBeInTheDocument();
    await waitFor(async () => expect(await kpi("Income")).toBe("$0.00"));
  });

  it("says when nothing needs restocking and nothing has moved", async () => {
    seedMockProducts([{ title: "Drill", quantity: 40 }]);
    renderDashboard();

    expect(await screen.findByText("Nothing is low on stock.")).toBeInTheDocument();
    expect(await screen.findByText("No movements yet.")).toBeInTheDocument();
  });

  it("offers a retry when the dashboard can't load", async () => {
    seed();
    setMockDashboardFailing(true);
    renderDashboard();

    const errors = await screen.findAllByRole("alert");
    expect(errors.length).toBeGreaterThan(0);

    setMockDashboardFailing(false);
    await user.click(within(errors[0] as HTMLElement).getByRole("button", { name: "Retry" }));

    await waitFor(async () => expect(await kpi("Active products")).toBe("3"));
  });
});
