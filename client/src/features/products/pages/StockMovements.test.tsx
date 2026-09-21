import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { mockMovements, seedMockProducts } from "@/mocks/productHandlers";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage } from "@/test/gatePages";

import { ProductsPage } from "./ProductsPage";

const user = userEvent.setup();

function renderProducts() {
  seedMockAccount({ displayName: "Stock Keeper", email: "stock@example.com", role: "STAFF", signedIn: true });
  return renderGatePage("/app/products", <ProductsPage />, { initialEntry: "/app/products" });
}

const rowOf = async (title: string) => (await screen.findByText(title)).closest("tr") as HTMLElement;

describe("inline stepper", () => {
  it("coalesces five fast + clicks into one RECEIVE of 5, attributed to the user", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 3 }]);
    renderProducts();
    const row = await rowOf("Hammer");

    for (let i = 0; i < 5; i += 1) await user.click(within(row).getByRole("button", { name: "Receive 1 Hammer" }));
    expect(within(row).getByText("8 PCS")).toBeInTheDocument();

    await waitFor(() => expect(mockMovements()).toHaveLength(1));
    expect(mockMovements()[0]).toMatchObject({
      type: "RECEIVE",
      delta: 5,
      quantityAfter: 8,
      createdBy: { displayName: "Stock Keeper" },
    });
    await waitFor(() => expect(within(row).getByText("8 PCS")).toBeInTheDocument());
  });

  it("sends nothing when the clicks cancel out, and one SHIP for a negative net", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 3 }]);
    renderProducts();
    const row = await rowOf("Hammer");

    await user.click(within(row).getByRole("button", { name: "Receive 1 Hammer" }));
    await user.click(within(row).getByRole("button", { name: "Ship 1 Hammer" }));
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(mockMovements()).toHaveLength(0);

    await user.click(within(row).getByRole("button", { name: "Ship 1 Hammer" }));
    await user.click(within(row).getByRole("button", { name: "Ship 1 Hammer" }));
    await waitFor(() => expect(mockMovements()).toHaveLength(1));
    expect(mockMovements()[0]).toMatchObject({ type: "SHIP", delta: -2 });
  });

  it("disables − at zero", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 0 }]);
    renderProducts();
    const row = await rowOf("Hammer");
    expect(within(row).getByRole("button", { name: "Ship 1 Hammer" })).toBeDisabled();
  });
});

describe("adjust stock dialog", () => {
  it("blocks submit below zero and shows the resulting on-hand", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 4 }]);
    renderProducts();
    await user.click(within(await rowOf("Hammer")).getByRole("button", { name: "Adjust stock of Hammer" }));

    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("radio", { name: "Ship" }));
    await user.type(dialog.getByLabelText(/Quantity/), "10");

    expect(dialog.getByRole("button", { name: "Record ship" })).toBeDisabled();
    expect(dialog.getByRole("alert")).toHaveTextContent("Only 4 PCS on hand.");

    await user.clear(dialog.getByLabelText(/Quantity/));
    await user.type(dialog.getByLabelText(/Quantity/), "3");
    expect(dialog.getByText("1")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Record ship" }));

    await waitFor(() => expect(mockMovements()).toHaveLength(1));
    expect(mockMovements()[0]).toMatchObject({ type: "SHIP", delta: -3, quantityAfter: 1 });
  });

  it("records a decrease adjustment only once a reason is given", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 4 }]);
    renderProducts();
    await user.click(within(await rowOf("Hammer")).getByRole("button", { name: "Adjust stock of Hammer" }));

    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("radio", { name: "Adjustment" }));
    expect(dialog.getByRole("radio", { name: "Decrease" })).toHaveAttribute("aria-checked", "true");
    expect(dialog.getByRole("list", { name: "Decrease when stock is:" })).toHaveTextContent("Stolen or lost");
    expect(dialog.queryByLabelText(/Note/)).not.toBeInTheDocument();

    await user.type(dialog.getByLabelText(/Quantity/), "5");
    expect(dialog.getByRole("alert")).toHaveTextContent("Only 4 PCS on hand.");
    await user.clear(dialog.getByLabelText(/Quantity/));
    await user.type(dialog.getByLabelText(/Quantity/), "2");

    const submit = dialog.getByRole("button", { name: "Record adjustment" });
    expect(submit).toBeDisabled();
    await user.type(dialog.getByLabelText("Reason"), "Exp");
    expect(dialog.getByRole("alert")).toHaveTextContent("Use 4–200 characters.");
    expect(submit).toBeDisabled();

    await user.type(dialog.getByLabelText("Reason"), "ired");
    await user.click(submit);

    await waitFor(() => expect(mockMovements()).toHaveLength(1));
    expect(mockMovements()[0]).toMatchObject({
      type: "ADJUSTMENT",
      delta: -2,
      quantityAfter: 2,
      reason: "Expired",
    });
  });

  it("records an increase adjustment as a positive delta", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 4 }]);
    renderProducts();
    await user.click(within(await rowOf("Hammer")).getByRole("button", { name: "Adjust stock of Hammer" }));

    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("radio", { name: "Adjustment" }));
    await user.click(dialog.getByRole("radio", { name: "Increase" }));
    expect(dialog.getByRole("list", { name: "Increase when stock is:" })).toHaveTextContent("Returned by a customer");
    await user.type(dialog.getByLabelText(/Quantity/), "3");
    await user.type(dialog.getByLabelText("Reason"), "Found in back room");
    expect(dialog.getByText("7")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Record adjustment" }));

    await waitFor(() => expect(mockMovements()).toHaveLength(1));
    expect(mockMovements()[0]).toMatchObject({ type: "ADJUSTMENT", delta: 3, quantityAfter: 7 });
  });
});

describe("stock history dialog", () => {
  it("lists movements newest first with the acting user, filterable by type", async () => {
    seedMockProducts([{ title: "Hammer", quantity: 3 }]);
    renderProducts();
    const row = await rowOf("Hammer");
    await user.click(within(row).getByRole("button", { name: "Receive 1 Hammer" }));
    await waitFor(() => expect(mockMovements()).toHaveLength(1));

    await user.click(within(row).getByRole("button", { name: "Stock history of Hammer" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("Stock Keeper")).toBeInTheDocument();
    expect(dialog.getByText("+1")).toBeInTheDocument();

    await chooseOption(user, dialog.getByRole("combobox", { name: "Type" }), "Ship");
    expect(await dialog.findByText("No movements of this type.")).toBeInTheDocument();
  });
});
