import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { mockObjectId } from "@/mocks/catalogHandlers";
import { seedMockProducts } from "@/mocks/productHandlers";
import { seedMockSettings } from "@/mocks/settingsHandlers";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage } from "@/test/gatePages";

import { ProductsPage } from "./ProductsPage";

const user = userEvent.setup();
const SUPPLIER = "Harbor Wholesale";

function signIn(role: "ADMIN" | "STAFF" = "ADMIN") {
  seedMockAccount({ displayName: "Stock Keeper", email: "stock@example.com", role, signedIn: true });
}

function renderProducts(initialEntry = "/app/products") {
  return renderGatePage("/app/products", <ProductsPage />, { initialEntry });
}

/** The product cell text, in row order (skips the header row). */
function productNames() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[2]?.textContent ?? "");
}

describe("ProductsPage", () => {
  it("lists products with quantity, unit and a stock badge", async () => {
    signIn();
    seedMockProducts([
      { title: "Hammer", sku: "HAM-1", quantity: 0 },
      { title: "Wrench", sku: "WRE-1", quantity: 4, unit: "BOX" },
    ]);
    renderProducts();

    const wrench = (await screen.findByText("Wrench")).closest("tr") as HTMLElement;
    expect(within(wrench).getByText("4 BOX")).toBeInTheDocument();
    expect(within(wrench).getByText("Low stock")).toBeInTheDocument();
    const hammer = screen.getByText("Hammer").closest("tr") as HTMLElement;
    expect(within(hammer).getByText("Out of stock")).toBeInTheDocument();
  });

  it("badges and prices by the Settings threshold and currency", async () => {
    signIn();
    seedMockSettings({ lowStockThreshold: 3, currency: "EUR" });
    seedMockProducts([{ title: "Wrench", sku: "WRE-1", quantity: 4, salePrice: 12.5 }]);
    renderProducts();

    const wrench = (await screen.findByText("Wrench")).closest("tr") as HTMLElement;
    expect(within(wrench).getByText("In stock")).toBeInTheDocument();
    expect(within(wrench).getByText("€12.50")).toBeInTheDocument();
  });

  it("sorts on the server when a column header is clicked, and marks aria-sort", async () => {
    signIn();
    seedMockProducts([
      { title: "Bravo", salePrice: 5 },
      { title: "Alpha", salePrice: 20 },
    ]);
    renderProducts();
    await screen.findByText("Alpha");

    await user.click(screen.getByRole("button", { name: /^Sale/ }));

    await waitFor(() => expect(productNames()[0]).toContain("Bravo"));
    expect(screen.getByRole("columnheader", { name: /Sale/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("filters to Unassigned suppliers and reads the filter back from the URL", async () => {
    signIn();
    seedMockProducts([
      { title: "Orphan", supplier: null },
      { title: "Supplied", supplier: mockObjectId("supplier", 1) },
    ]);
    renderProducts("/app/products?supplier=unassigned");

    await screen.findByText("Orphan");
    expect(screen.queryByText("Supplied")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Supplier" })).toHaveTextContent("Unassigned");
  });

  it("shows Archive only to accounts the permission map allows", async () => {
    signIn("STAFF");
    seedMockProducts([{ title: "Hammer" }]);
    renderProducts();

    await screen.findByText("Hammer");
    expect(screen.getByRole("button", { name: "Edit Hammer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archive Hammer" })).not.toBeInTheDocument();
  });

  it("archives after confirmation and drops the row", async () => {
    signIn("ADMIN");
    seedMockProducts([{ title: "Hammer" }, { title: "Wrench" }]);
    renderProducts();
    await screen.findByText("Hammer");

    await user.click(screen.getByRole("button", { name: "Archive Hammer" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(screen.queryByText("Hammer")).not.toBeInTheDocument());
    expect(screen.getByText("Wrench")).toBeInTheDocument();
  });

  it("creates a product from the form with an opening quantity", async () => {
    signIn("STAFF");
    seedMockProducts([]);
    renderProducts();
    await user.click(await screen.findByRole("button", { name: "Add product" }));

    const form = within(await screen.findByRole("dialog"));
    await user.type(form.getByLabelText("Title"), "Claw Hammer");
    await user.type(form.getByLabelText("SKU"), "ham-9");
    await chooseOption(user, form.getByLabelText("Category"), "Beverages");
    await user.type(form.getByLabelText("Cost price"), "4");
    await user.type(form.getByLabelText("Sale price"), "9.5");
    await user.type(form.getByLabelText(/Opening quantity/), "25");
    await user.click(form.getByRole("button", { name: "Add product" }));

    const row = (await screen.findByText("Claw Hammer")).closest("tr") as HTMLElement;
    expect(within(row).getByText("HAM-9")).toBeInTheDocument();
    expect(within(row).getByText("25 PCS")).toBeInTheDocument();
  });

  it("assigns a supplier to the selected rows and they leave the Unassigned filter", async () => {
    signIn("STAFF");
    seedMockProducts([
      { title: "Orphan A", supplier: null },
      { title: "Orphan B", supplier: null },
    ]);
    renderProducts("/app/products?supplier=unassigned");
    await screen.findByText("Orphan A");

    await user.click(screen.getByRole("checkbox", { name: "Select all products on this page" }));
    const bulk = within(screen.getByRole("region", { name: "Bulk actions" }));
    await chooseOption(user, bulk.getByRole("combobox", { name: "Assign supplier" }), SUPPLIER);
    await user.click(bulk.getByRole("button", { name: "Apply" }));

    await waitFor(() => expect(screen.queryByText("Orphan A")).not.toBeInTheDocument());
  });
});
