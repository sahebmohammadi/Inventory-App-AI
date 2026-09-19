import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import * as authApi from "@/features/auth/api";
import { MOCK_LINKED_TELEGRAM, seedMockAccount, setMockDeviceSessions } from "@/mocks/handlers";
import { renderGatePage } from "@/test/gatePages";

import { ProfilePage } from "./ProfilePage";

/** The mock auto-advances AWAITING_START -> AWAITING_OTP after 3s; the client polls every 2s. */
const OTP_PANEL_TIMEOUT = 8000;

const user = userEvent.setup();

function signIn(overrides: Partial<Parameters<typeof seedMockAccount>[0]> = {}) {
  return seedMockAccount({
    displayName: "Pat Profile",
    email: "pat@example.com",
    signedIn: true,
    ...overrides,
  });
}

function renderProfile() {
  return renderGatePage("/app/profile", <ProfilePage />);
}

function credentialSection(name: "Password" | "Telegram") {
  return within(screen.getByRole("region", { name }));
}

async function confirmInDialog(buttonName: RegExp) {
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: buttonName }));
}

describe("ProfilePage", () => {
  it("shows the Account, its sign-in methods, and its Device sessions", async () => {
    signIn({ telegramId: 42, telegramUsername: "pat_tg" });
    renderProfile();

    expect(await screen.findByLabelText(/display name/i)).toHaveValue("Pat Profile");
    expect(screen.getByText("pat@example.com")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(credentialSection("Password").getByText("Set")).toBeInTheDocument();
    expect(credentialSection("Telegram").getByText("Linked as @pat_tg")).toBeInTheDocument();
    expect(await screen.findByText("This device")).toBeInTheDocument();
    expect(screen.getByText("Chrome on macOS")).toBeInTheDocument();
    expect(screen.getByText("Safari on iOS")).toBeInTheDocument();
  });

  it("renames the Account", async () => {
    signIn();
    renderProfile();

    const input = await screen.findByLabelText(/display name/i);
    await user.clear(input);
    await user.type(input, "Pat Renamed");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(async () => expect((await authApi.me()).displayName).toBe("Pat Renamed"));
  });

  it("won't let the only sign-in method be removed", async () => {
    signIn();
    renderProfile();

    await screen.findByLabelText(/display name/i);
    expect(credentialSection("Password").getByRole("button", { name: "Remove password" })).toBeDisabled();
    expect(credentialSection("Password").getByText(/your only way to sign in/i)).toBeInTheDocument();
  });

  it("unlinks Telegram after confirming", async () => {
    signIn({ telegramId: 42, telegramUsername: "pat_tg" });
    renderProfile();

    await user.click(await screen.findByRole("button", { name: "Unlink Telegram" }));
    await confirmInDialog(/unlink telegram/i);

    expect(await credentialSection("Telegram").findByText("Not linked")).toBeInTheDocument();
    expect(credentialSection("Password").getByRole("button", { name: "Remove password" })).toBeDisabled();
  });

  it("keeps Telegram when the confirmation is cancelled", async () => {
    signIn({ telegramId: 42, telegramUsername: "pat_tg" });
    renderProfile();

    await user.click(await screen.findByRole("button", { name: "Unlink Telegram" }));
    await confirmInDialog(/cancel/i);

    expect(credentialSection("Telegram").getByText("Linked as @pat_tg")).toBeInTheDocument();
    expect((await authApi.me()).telegramId).toBe(42);
  });

  it("adds a password to a Telegram-only Account", async () => {
    signIn({ hasPassword: false, telegramId: 42, telegramUsername: "pat_tg" });
    renderProfile();

    await user.click(await screen.findByRole("button", { name: "Add password" }));
    await user.type(screen.getByLabelText(/new password/i), "short");
    await user.click(screen.getByRole("button", { name: "Add password" }));
    expect(await screen.findByText(/at least 10 characters/i, { selector: ".text-destructive" })).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/new password/i));
    await user.type(screen.getByLabelText(/new password/i), "BrandNewPass42");
    await user.click(screen.getByRole("button", { name: "Add password" }));

    expect(await credentialSection("Password").findByText("Set")).toBeInTheDocument();
  });

  it(
    "links Telegram through the bot's code",
    async () => {
      signIn();
      renderProfile();

      await user.click(await screen.findByRole("button", { name: "Link Telegram" }));
      expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();
      const input = await screen.findByRole(
        "textbox",
        { name: /telegram sign-in code/i },
        { timeout: OTP_PANEL_TIMEOUT },
      );
      await user.type(input, "000000");

      expect(
        await credentialSection("Telegram").findByText(`Linked as @${MOCK_LINKED_TELEGRAM.telegramUsername}`),
      ).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 4000,
  );

  it("signs out everywhere, this browser included", async () => {
    signIn();
    const router = renderProfile();

    await user.click(await screen.findByRole("button", { name: "Sign out everywhere" }));
    await confirmInDialog(/sign out everywhere/i);

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    await expect(authApi.me()).rejects.toThrow();
  });

  it("offers a retry when the sessions can't be loaded", async () => {
    signIn();
    setMockDeviceSessions("error");
    renderProfile();

    expect(await screen.findByText(/could not load your sessions/i)).toBeInTheDocument();
    setMockDeviceSessions([]);
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText(/no active sessions/i)).toBeInTheDocument();
  });
});
