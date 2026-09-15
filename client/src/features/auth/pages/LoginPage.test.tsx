import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";

import { HomePage } from "./HomePage";
import { LoginPage } from "./LoginPage";

/** The mock auto-advances AWAITING_START -> AWAITING_OTP after 3s; the client polls every 2s. */
const OTP_PANEL_TIMEOUT = 8000;

function renderLoginPage(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/home", element: <HomePage /> },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function reachCodePanel() {
  renderLoginPage("/login?tab=telegram");

  expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();

  return screen.findByRole(
    "textbox",
    { name: /telegram sign-in code/i },
    { timeout: OTP_PANEL_TIMEOUT },
  );
}

describe("Telegram sign-in tab", () => {
  it(
    "walks start panel -> code panel -> signed-in flow",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "000000");

      expect(await screen.findByText("telegram.user@example.com")).toBeInTheDocument();
      expect(screen.getByText("Signed in")).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "shows an error message for a wrong code",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "111111");

      expect(await screen.findByText(/incorrect code/i)).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});

describe("Telegram sign-in — unrecognised Telegram id", () => {
  it(
    "walks start panel -> code panel -> profile form -> signed-in",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "424242");

      const nameInput = await screen.findByRole("textbox", { name: /^name$/i });
      expect(nameInput).toHaveValue("New Telegram Person");

      await user.type(screen.getByRole("textbox", { name: /^email$/i }), "brandnew@example.com");
      await user.click(screen.getByRole("button", { name: /continue/i }));

      expect(await screen.findByText("brandnew@example.com")).toBeInTheDocument();
      expect(screen.getByText("Signed in")).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});

describe("Telegram sign-in — email belongs to an existing Account", () => {
  it(
    "shows the check-inbox panel with a dev mail link when the email has no Linked Telegram",
    async () => {
      seedMockAccount({ displayName: "Priya Password", email: "priya@example.com" });
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "424242");
      await user.type(screen.getByRole("textbox", { name: /^email$/i }), "priya@example.com");
      await user.click(screen.getByRole("button", { name: /continue/i }));

      expect(await screen.findByText(/check your inbox/i)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /confirmation link/i })).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "shows TELEGRAM_ALREADY_LINKED on the email field when the email has a different Linked Telegram",
    async () => {
      seedMockAccount({
        displayName: "Theo Telegram",
        email: "theo@example.com",
        telegramId: 999_888_777,
        telegramUsername: "theo_tg",
      });
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "424242");
      await user.type(screen.getByRole("textbox", { name: /^email$/i }), "theo@example.com");
      await user.click(screen.getByRole("button", { name: /continue/i }));

      expect(
        await screen.findByText(/already has a different linked telegram/i),
      ).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});

describe("login tab memory", () => {
  it("opens the Telegram tab when ?tab=telegram is present", async () => {
    renderLoginPage("/login?tab=telegram");
    expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();
  });

  it("defaults to the Email tab otherwise", async () => {
    renderLoginPage("/login");
    expect(
      await screen.findByLabelText(/^email$/i, { selector: "input" }),
    ).toBeInTheDocument();
  });
});
