import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { errorBody, seedMockAccount } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { chooseOption } from "@/test/dropdown";
import { renderGatePage } from "@/test/gatePages";
import { setMockMediaMatches } from "@/test/matchMedia";

import { UsersPage } from "./UsersPage";

const user = userEvent.setup();

function signInAsAdmin() {
  return seedMockAccount({
    displayName: "Ava Admin",
    email: "ava@example.com",
    role: "ADMIN",
    signedIn: true,
  });
}

function renderUsers(initialEntry = "/app/users") {
  return renderGatePage("/app/users", <UsersPage />, { initialEntry });
}

/** Scopes a query to the rows: the toolbar's filter options repeat every status word. */
function table() {
  return within(screen.getByRole("table"));
}

function openMenu(displayName: string) {
  return user.click(screen.getByRole("button", { name: `Actions for ${displayName}` }));
}

describe("UsersPage", () => {
  it("lists accounts newest first, with status, role and verification", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    seedMockAccount({
      displayName: "Uma Unverified",
      email: "uma@example.com",
      status: "PENDING",
      emailVerified: false,
    });
    renderUsers();

    const rows = await screen.findAllByRole("row");
    // One header row, then newest first.
    expect(rows.slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent)).toEqual([
      "Uma Unverified",
      "Sam Staff",
      "Ava Admin",
    ]);
    expect(table().getByText("Unverified")).toBeInTheDocument();
    expect(table().getByText("Pending")).toBeInTheDocument();
  });

  it("shows skeletons while loading, then the rows", async () => {
    signInAsAdmin();
    renderUsers();

    expect(screen.getByLabelText("Loading users")).toBeInTheDocument();
    expect(await screen.findByText("Ava Admin")).toBeInTheDocument();
  });

  it("offers to clear the filters when they match nobody", async () => {
    signInAsAdmin();
    const router = renderUsers("/app/users?search=zzz&status=REJECTED");

    expect(await screen.findByText("No users match these filters.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(await screen.findByText("Ava Admin")).toBeInTheDocument();
  });

  it("offers a retry when the list fails", async () => {
    signInAsAdmin();
    server.use(http.get("*/api/users", () => HttpResponse.error()));
    renderUsers();

    expect(await screen.findByText("Could not load users.")).toBeInTheDocument();

    server.resetHandlers();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Ava Admin")).toBeInTheDocument();
  });

  it("mirrors the filters and sort into the URL", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    const router = renderUsers();
    await screen.findByText("Sam Staff");

    await chooseOption(user, screen.getByRole("combobox", { name: "Role" }), "Admin");
    await waitFor(() => expect(router.state.location.search).toBe("?role=ADMIN"));
    await waitFor(() => expect(screen.queryByText("Sam Staff")).not.toBeInTheDocument());

    await chooseOption(user, screen.getByRole("combobox", { name: "Sort by" }), "Name A→Z");
    await waitFor(() => {
      const params = new URLSearchParams(router.state.location.search);
      expect(params.get("sort")).toBe("displayName");
      expect(params.get("order")).toBe("asc");
    });
  });

  it("filters to the approval queue from the pending chip", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Piper Pending", email: "piper@example.com", status: "PENDING" });
    const router = renderUsers();

    await user.click(await screen.findByRole("button", { name: "Pending (1)" }));

    await waitFor(() => expect(router.state.location.search).toBe("?status=PENDING"));
    expect(await screen.findByText("Piper Pending")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Ava Admin")).not.toBeInTheDocument());
  });

  it("blocks Approve on an unverified account and says why", async () => {
    signInAsAdmin();
    seedMockAccount({
      displayName: "Uma Unverified",
      email: "uma@example.com",
      status: "PENDING",
      emailVerified: false,
    });
    renderUsers();
    await screen.findByText("Uma Unverified");

    await openMenu("Uma Unverified");

    const approve = await screen.findByRole("menuitem", { name: /Approve/ });
    expect(approve).toHaveAttribute("aria-disabled", "true");
    expect(approve).toHaveTextContent("Email not verified");

    // aria-disabled rather than disabled, so it stays hoverable and the reason can open.
    await user.hover(approve);
    expect(await screen.findByText(/Approving needs a verified email address/)).toBeInTheDocument();
  });

  it("renders a card per account below the sm breakpoint", async () => {
    setMockMediaMatches(false);
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    renderUsers();

    const card = await screen.findByRole("article", { name: "Sam Staff" });
    expect(within(card).getByText("sam@example.com")).toBeInTheDocument();
    expect(within(card).getByText("Staff")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions for Sam Staff" })).toBeInTheDocument();
  });

  it("blocks rejecting and demoting your own account", async () => {
    signInAsAdmin();
    renderUsers();
    await screen.findByText("Ava Admin");

    await openMenu("Ava Admin");

    expect(await screen.findByRole("menuitem", { name: /Reject/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: /Make staff/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("approves a verified pending account", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Piper Pending", email: "piper@example.com", status: "PENDING" });
    renderUsers();
    await screen.findByText("Piper Pending");

    await openMenu("Piper Pending");
    await user.click(await screen.findByRole("menuitem", { name: "Approve" }));

    await waitFor(() => expect(table().queryByText("Pending")).not.toBeInTheDocument());
    expect(table().getAllByText("Active")).toHaveLength(2);
  });

  it("refuses a rejection with no reason, then rejects with one", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    renderUsers();
    await screen.findByText("Sam Staff");

    await openMenu("Sam Staff");
    await user.click(await screen.findByRole("menuitem", { name: "Reject" }));

    const dialog = await screen.findByRole("dialog", { name: "Reject Sam Staff?" });
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(await within(dialog).findByText("A rejection needs a reason")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Reason"), "Left the company");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(table().getByText("Rejected")).toBeInTheDocument());
    expect(table().getByText("Left the company")).toBeInTheDocument();
  });

  it("makes verify-manually wait for the address to be typed", async () => {
    signInAsAdmin();
    seedMockAccount({
      displayName: "Uma Unverified",
      email: "uma@example.com",
      status: "PENDING",
      emailVerified: false,
    });
    renderUsers();
    await screen.findByText("Uma Unverified");

    await openMenu("Uma Unverified");
    await user.click(await screen.findByRole("menuitem", { name: "Verify manually" }));

    const dialog = await screen.findByRole("dialog", { name: /Verify Uma Unverified/ });
    const confirm = within(dialog).getByRole("button", { name: "Verify email" });
    expect(confirm).toBeDisabled();

    await user.type(within(dialog).getByLabelText("Email address"), "uma@example.co");
    expect(confirm).toBeDisabled();

    await user.type(within(dialog).getByLabelText("Email address"), "m");
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(table().queryByText("Unverified")).not.toBeInTheDocument());
  });

  it("shows a temporary password exactly once", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    renderUsers();
    await screen.findByText("Sam Staff");

    await openMenu("Sam Staff");
    await user.click(await screen.findByRole("menuitem", { name: "Issue temporary password" }));

    const warning = await screen.findByRole("alertdialog");
    expect(warning).toHaveTextContent(/overwrites their current password/);
    await user.click(within(warning).getByRole("button", { name: "Issue password" }));

    const reveal = await screen.findByRole("dialog", { name: /Temporary password for Sam Staff/ });
    expect(within(reveal).getByText("Mock-Temp-4821")).toBeInTheDocument();
    await user.click(within(reveal).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(screen.queryByText("Mock-Temp-4821")).not.toBeInTheDocument());

    await openMenu("Sam Staff");
    await user.click(await screen.findByRole("menuitem", { name: "Issue temporary password" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(screen.queryByText("Mock-Temp-4821")).not.toBeInTheDocument();
  });

  it("unlinks Telegram only from an account that also has a password", async () => {
    signInAsAdmin();
    seedMockAccount({
      displayName: "Theo Telegram",
      email: "theo@example.com",
      telegramId: 111,
      telegramUsername: "theo",
    });
    seedMockAccount({
      displayName: "Tina TelegramOnly",
      email: "tina@example.com",
      telegramId: 222,
      telegramUsername: "tina",
      hasPassword: false,
    });
    renderUsers();
    await screen.findByText("Theo Telegram");

    await openMenu("Tina TelegramOnly");
    expect(await screen.findByRole("menuitem", { name: "Issue temporary password" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Unlink Telegram" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await openMenu("Theo Telegram");
    await user.click(await screen.findByRole("menuitem", { name: "Unlink Telegram" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Unlink Telegram" }));

    await waitFor(() => expect(screen.queryByText("@theo")).not.toBeInTheDocument());
  });

  it("explains a SELF_ACTION refusal inside the dialog", async () => {
    signInAsAdmin();
    seedMockAccount({ displayName: "Sam Staff", email: "sam@example.com" });
    server.use(
      http.patch("*/api/users/:id", () =>
        HttpResponse.json(errorBody("SELF_ACTION", "You can't reject your own account"), {
          status: 403,
        }),
      ),
    );
    renderUsers();
    await screen.findByText("Sam Staff");

    await openMenu("Sam Staff");
    await user.click(await screen.findByRole("menuitem", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog", { name: "Reject Sam Staff?" });
    await user.type(within(dialog).getByLabelText("Reason"), "Left the company");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You can't do that to your own account.",
    );
  });

  it("explains a LAST_ADMIN refusal inside the dialog", async () => {
    signInAsAdmin();
    const other = seedMockAccount({
      displayName: "Bea Backup",
      email: "bea@example.com",
      role: "ADMIN",
    });
    server.use(
      http.patch(`*/api/users/${other._id}`, () =>
        HttpResponse.json(errorBody("LAST_ADMIN", "The last active admin can't be demoted"), {
          status: 409,
        }),
      ),
    );
    renderUsers();
    await screen.findByText("Bea Backup");

    await openMenu("Bea Backup");
    await user.click(await screen.findByRole("menuitem", { name: "Make staff" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Make staff" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This is the last active admin. Promote someone else first.",
    );
  });
});
