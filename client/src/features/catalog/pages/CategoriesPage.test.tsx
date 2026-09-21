import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockCategories } from "@/mocks/catalogHandlers";
import { seedMockAccount } from "@/mocks/handlers";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage } from "@/test/gatePages";

import { CategoriesPage } from "./CategoriesPage";

const user = userEvent.setup();

function signIn(role: "ADMIN" | "STAFF" = "ADMIN") {
  seedMockAccount({ displayName: "Cat Keeper", email: "cat@example.com", role, signedIn: true });
}

function renderCategories(initialEntry = "/app/categories") {
  return renderGatePage("/app/categories", <CategoriesPage />, {
    initialEntry,
    routes: [{ path: "/app/products", element: <p>Stub products</p> }],
  });
}

function cardTitles() {
  return screen.getAllByRole("article").map((card) => card.getAttribute("aria-label"));
}

describe("CategoriesPage", () => {
  it("lists categories newest first with their product counts", async () => {
    signIn();
    seedMockCategories([
      { title: "Beverages", productCount: 12 },
      { title: "Bakery", productCount: 1 },
      { title: "Dairy" },
    ]);
    renderCategories();

    await screen.findByRole("article", { name: "Dairy" });
    expect(cardTitles()).toEqual(["Dairy", "Bakery", "Beverages"]);
    expect(within(screen.getByRole("article", { name: "Beverages" })).getByText("12 products")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Bakery" })).getByText("1 product")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Dairy" })).getByText("No products")).toBeInTheDocument();
  });

  it("searches and sorts through the URL", async () => {
    signIn();
    seedMockCategories([{ title: "Frozen Veg" }, { title: "bakery" }, { title: "Frozen Desserts" }]);
    const router = renderCategories();
    await screen.findByRole("article", { name: "bakery" });

    await user.type(screen.getByRole("searchbox", { name: "Search categories" }), "froz");
    await waitFor(() => expect(router.state.location.search).toBe("?search=froz"));
    await waitFor(() => expect(cardTitles()).toEqual(["Frozen Desserts", "Frozen Veg"]));

    await chooseOption(user, screen.getByRole("combobox", { name: "Sort by" }), "Name A→Z");
    await waitFor(() => expect(cardTitles()).toEqual(["Frozen Desserts", "Frozen Veg"]));
    expect(new URLSearchParams(router.state.location.search).get("sort")).toBe("title");
    expect(new URLSearchParams(router.state.location.search).get("order")).toBe("asc");
  });

  it("says when a search finds nothing", async () => {
    signIn();
    renderCategories("/app/categories?search=zzz");

    expect(await screen.findByText("No categories match “zzz”.")).toBeInTheDocument();
  });

  it("pages through 12 at a time", async () => {
    signIn();
    seedMockCategories(Array.from({ length: 13 }, (_, i) => ({ title: `Category ${String(i).padStart(2, "0")}` })));
    const router = renderCategories();

    await screen.findByText("Page 1 of 2 · 13 total");
    expect(screen.getAllByRole("article")).toHaveLength(12);

    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(cardTitles()).toEqual(["Category 00"]));
    expect(router.state.location.search).toBe("?page=2");
  });

  it("adds a category, and maps a duplicate title onto the field", async () => {
    signIn("STAFF");
    seedMockCategories([{ title: "Snack Foods" }]);
    renderCategories();
    await screen.findByRole("article", { name: "Snack Foods" });

    await user.click(screen.getByRole("button", { name: "Add category" }));
    const dialog = await screen.findByRole("dialog", { name: "New category" });
    await user.type(within(dialog).getByLabelText("Title"), "  snack   FOODS ");
    await user.click(within(dialog).getByRole("button", { name: "Add category" }));

    expect(await within(dialog).findByText("A category with this title already exists.")).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Frozen");
    await user.click(within(dialog).getByRole("button", { name: "Add category" }));

    expect(await screen.findByRole("article", { name: "Frozen" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears a description when it's emptied on edit", async () => {
    signIn();
    seedMockCategories([{ title: "Dairy", description: "Milk and cheese" }]);
    renderCategories();

    await user.click(await screen.findByRole("button", { name: "Edit Dairy" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit category" });
    await user.clear(within(dialog).getByLabelText(/description/i));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    const card = screen.getByRole("article", { name: "Dairy" });
    expect(await within(card).findByText("No description.")).toBeInTheDocument();
  });

  it("explains a refused delete and links to the category's products", async () => {
    signIn();
    const [tools] = seedMockCategories([{ title: "Tools", productCount: 3 }]);
    renderCategories();

    await user.click(await screen.findByRole("button", { name: "Delete Tools" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(await within(dialog).findByText("Can't delete “Tools”")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "View products" })).toHaveAttribute(
      "href",
      `/app/products?category=${tools?._id}`,
    );
    // The modal hides the page from assistive tech while open.
    expect(screen.getByRole("article", { name: "Tools", hidden: true })).toBeInTheDocument();
  });

  it("deletes an unused category after confirming", async () => {
    signIn();
    seedMockCategories([{ title: "Seasonal" }, { title: "Garden" }]);
    renderCategories();

    await user.click(await screen.findByRole("button", { name: "Delete Seasonal" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(cardTitles()).toEqual(["Garden"]));
  });

  it("lets STAFF add and edit but hides delete", async () => {
    signIn("STAFF");
    seedMockCategories([{ title: "Office" }]);
    renderCategories();

    expect(await screen.findByRole("button", { name: "Edit Office" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add category" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Office" })).not.toBeInTheDocument();
  });

  it("offers a retry when the list can't load", async () => {
    renderCategories();

    expect(await screen.findByText("Could not load categories.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
