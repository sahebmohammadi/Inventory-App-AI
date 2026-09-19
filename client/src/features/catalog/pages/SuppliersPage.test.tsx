import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockSuppliers } from "@/mocks/catalogHandlers";
import { seedMockAccount } from "@/mocks/handlers";
import { renderGatePage } from "@/test/gatePages";

import { SuppliersPage } from "./SuppliersPage";

const user = userEvent.setup();

function signIn(role: "ADMIN" | "STAFF" = "ADMIN") {
  seedMockAccount({ displayName: "Sup Keeper", email: "sup@example.com", role, signedIn: true });
}

function renderSuppliers() {
  return renderGatePage("/app/suppliers", <SuppliersPage />, {
    routes: [{ path: "/app/products", element: <p>Stub products</p> }],
  });
}

const acme = {
  name: "Acme Wholesale",
  contactPerson: "Dana Reyes",
  phone: "+1 555 0100",
  telegram: "@acme_sales",
  email: "orders@acme.example",
  address: "12 Dock Road",
  productCount: 2,
};

describe("SuppliersPage", () => {
  it("shows contact details and links to the supplier's products", async () => {
    signIn();
    const [supplier] = seedMockSuppliers([acme]);
    renderSuppliers();

    const card = await screen.findByRole("article", { name: "Acme Wholesale" });
    expect(within(card).getByText("Dana Reyes")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "orders@acme.example" })).toHaveAttribute(
      "href",
      "mailto:orders@acme.example",
    );
    expect(within(card).getByText("@acme_sales")).toBeInTheDocument();
    expect(within(card).getByText("2 products")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "View products" })).toHaveAttribute(
      "href",
      `/app/products?supplier=${supplier?._id}`,
    );
  });

  it("adds a supplier with only a name, leaving empty contact fields out", async () => {
    signIn("STAFF");
    seedMockSuppliers([{ name: "Existing Supplier" }]);
    renderSuppliers();

    await user.click(await screen.findByRole("button", { name: "Add supplier" }));
    const dialog = await screen.findByRole("dialog", { name: "New supplier" });
    await user.type(within(dialog).getByLabelText("Name"), "Northwind");
    await user.click(within(dialog).getByRole("button", { name: "Add supplier" }));

    const card = await screen.findByRole("article", { name: "Northwind" });
    expect(within(card).getByText("No contact details.")).toBeInTheDocument();
  });

  it("checks the Telegram handle and email with the shared schema", async () => {
    signIn();
    seedMockSuppliers([{ name: "Existing Supplier" }]);
    renderSuppliers();

    await user.click(await screen.findByRole("button", { name: "Add supplier" }));
    const dialog = await screen.findByRole("dialog", { name: "New supplier" });
    await user.type(within(dialog).getByLabelText("Name"), "Northwind");
    await user.type(within(dialog).getByLabelText(/telegram/i), "northwind");
    await user.type(within(dialog).getByLabelText(/email/i), "not-an-email");
    await user.click(within(dialog).getByRole("button", { name: "Add supplier" }));

    expect(await within(dialog).findByText("Telegram handle must start with @")).toBeInTheDocument();
    expect(within(dialog).getByText("Invalid email")).toBeInTheDocument();
  });

  it("maps a duplicate name onto the field", async () => {
    signIn();
    seedMockSuppliers([{ name: "Acme Wholesale" }]);
    renderSuppliers();

    await user.click(await screen.findByRole("button", { name: "Add supplier" }));
    const dialog = await screen.findByRole("dialog", { name: "New supplier" });
    await user.type(within(dialog).getByLabelText("Name"), "ACME wholesale");
    await user.click(within(dialog).getByRole("button", { name: "Add supplier" }));

    expect(await within(dialog).findByText("A supplier with this name already exists.")).toBeInTheDocument();
  });

  it("clears contact fields emptied on edit and keeps the rest", async () => {
    signIn();
    seedMockSuppliers([acme]);
    renderSuppliers();

    await user.click(await screen.findByRole("button", { name: "Edit Acme Wholesale" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit supplier" });
    await user.clear(within(dialog).getByLabelText(/email/i));
    await user.clear(within(dialog).getByLabelText(/telegram/i));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const card = screen.getByRole("article", { name: "Acme Wholesale" });
    await waitFor(() => expect(within(card).queryByText("orders@acme.example")).not.toBeInTheDocument());
    expect(within(card).queryByText("@acme_sales")).not.toBeInTheDocument();
    expect(within(card).getByText("Dana Reyes")).toBeInTheDocument();
  });

  it("offers the add action from the empty state", async () => {
    signIn();
    seedMockSuppliers([]);
    renderSuppliers();

    expect(await screen.findByText("No suppliers yet.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add supplier" })).toHaveLength(2);
  });

  it("explains a refused delete", async () => {
    signIn();
    seedMockSuppliers([acme]);
    renderSuppliers();

    await user.click(await screen.findByRole("button", { name: "Delete Acme Wholesale" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(await within(dialog).findByText("Can't delete “Acme Wholesale”")).toBeInTheDocument();
  });
});
