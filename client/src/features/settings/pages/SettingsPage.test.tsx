import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { failNextMockSettingsRead, seedMockSettings } from "@/mocks/settingsHandlers";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage } from "@/test/gatePages";

import { SettingsPage } from "./SettingsPage";

const user = userEvent.setup();

function signInAsAdmin() {
  return seedMockAccount({ displayName: "Ada Admin", email: "ada@example.com", role: "ADMIN", signedIn: true });
}

function renderSettings(options: { prefetchSettings?: boolean } = {}) {
  return renderGatePage("/app/settings", <SettingsPage />, options);
}

describe("SettingsPage", () => {
  it("shows the current settings, as defaults nobody has edited", async () => {
    signInAsAdmin();
    renderSettings();

    expect(await screen.findByLabelText("Low-stock threshold")).toHaveValue(10);
    expect(screen.getByRole("combobox", { name: "Currency" })).toHaveTextContent("USD — US Dollar");
    expect(screen.getByText("Products with 1–10 units are low stock.")).toBeInTheDocument();
    expect(screen.getByText("Defaults, never edited")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("saves a new threshold and says who saved it", async () => {
    signInAsAdmin();
    renderSettings();

    const input = await screen.findByLabelText("Low-stock threshold");
    await user.clear(input);
    await user.type(input, "4");
    expect(screen.getByText("Products with 1–4 units are low stock.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/by Ada Admin$/)).toBeInTheDocument();
    expect(screen.getByLabelText("Low-stock threshold")).toHaveValue(4);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("rejects a negative threshold without saving", async () => {
    signInAsAdmin();
    renderSettings();

    const input = await screen.findByLabelText("Low-stock threshold");
    await user.clear(input);
    await user.type(input, "-3");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/greater than or equal to 0/i)).toBeInTheDocument();
    expect(screen.getByText("Defaults, never edited")).toBeInTheDocument();
  });

  it("asks before changing the currency, and changes nothing on cancel", async () => {
    signInAsAdmin();
    renderSettings();

    await chooseOption(user, await screen.findByRole("combobox", { name: "Currency" }), "EUR — Euro");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("nothing is converted");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Defaults, never edited")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Change currency" }));

    expect(await screen.findByText(/by Ada Admin$/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Currency" })).toHaveTextContent("EUR — Euro");
  });

  it("doesn't save a currency change when Enter is pressed", async () => {
    signInAsAdmin();
    renderSettings();

    await chooseOption(user, await screen.findByRole("combobox", { name: "Currency" }), "EUR — Euro");
    await user.type(screen.getByLabelText("Low-stock threshold"), "{Enter}");

    expect(screen.queryByText(/by Ada Admin$/)).not.toBeInTheDocument();
    expect(screen.getByText("Defaults, never edited")).toBeInTheDocument();
  });

  it("offers a retry when the settings can't be loaded", async () => {
    signInAsAdmin();
    seedMockSettings({ lowStockThreshold: 7 });
    failNextMockSettingsRead();
    renderSettings({ prefetchSettings: false });

    await user.click(await screen.findByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.getByLabelText("Low-stock threshold")).toHaveValue(7));
  });
});
