import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MOCK_RATE_LIMITED_EMAIL, rateLimitedResponse, seedMockAccount } from "@/mocks/handlers";
import { server } from "@/mocks/server";

import * as authApi from "@/features/auth/api";
import { useMe } from "@/features/auth/hooks";

import { LoginPage } from "./LoginPage";
import { VerifyEmailPage } from "./VerifyEmailPage";

/** Stands in for the dashboard, echoing the session so sign-in round-trips stay observable. */
function DashboardStub() {
  const meQuery = useMe();
  return (
    <div>
      <h1>Dashboard</h1>
      <p>{meQuery.data?.email}</p>
    </div>
  );
}

/** The mock auto-advances AWAITING_START -> AWAITING_OTP after 3s; the client polls every 2s. */
const OTP_PANEL_TIMEOUT = 8000;

function renderLoginPage(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/app/dashboard", element: <DashboardStub /> },
      { path: "/verify-email", element: <VerifyEmailPage /> },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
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

afterEach(() => {
  vi.useRealTimers();
});

describe("Telegram sign-in tab", () => {
  it(
    "walks start panel -> code panel -> signed-in flow",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "000000");

      expect(await screen.findByText("telegram.user@example.com")).toBeInTheDocument();
      expect(screen.getByText("Dashboard")).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "shows an error message with attempts left for a wrong code",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "111111");

      expect(await screen.findByText(/incorrect code/i)).toBeInTheDocument();
      expect(screen.getByText(/2 attempts left/i)).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "shows an expired-code message without spending an attempt",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "555555");

      expect(await screen.findByText(/code has expired/i)).toBeInTheDocument();
      // Attempts weren't spent — a wrong code right after still reports 2 left, not 1.
      await user.type(screen.getByRole("textbox", { name: /telegram sign-in code/i }), "111111");
      expect(await screen.findByText(/2 attempts left/i)).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "destroys the Auth session on the third wrong code and offers Start over",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "111111");
      await screen.findByText(/2 attempts left/i);
      await user.type(screen.getByRole("textbox", { name: /telegram sign-in code/i }), "111111");
      await screen.findByText(/1 attempt left/i);
      await user.type(screen.getByRole("textbox", { name: /telegram sign-in code/i }), "111111");

      expect(await screen.findByText(/this sign-in attempt has expired/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /start over/i })).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});

describe("Telegram sign-in — resend", () => {
  it(
    "shows the resend button disabled with a countdown, then enables it once the server's cooldown has passed",
    async () => {
      await reachCodePanel();

      const resendButton = await screen.findByRole("button", { name: /resend code/i });
      expect(resendButton).toBeDisabled();
      expect(resendButton).toHaveTextContent(/resend code \(\d:\d\d\)/i);

      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(Date.now() + 61 * 1000);

      expect(
        await screen.findByRole(
          "button",
          { name: /^resend code$/i },
          { timeout: OTP_PANEL_TIMEOUT },
        ),
      ).toBeEnabled();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "resend survives a reload: the countdown reflects the server timestamp, not a local restart",
    async () => {
      await reachCodePanel();

      const firstResendButton = await screen.findByRole("button", { name: /resend code/i });
      expect(firstResendButton).toBeDisabled();

      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(Date.now() + 61 * 1000);
      const enabledButton = await screen.findByRole(
        "button",
        { name: /^resend code$/i },
        { timeout: OTP_PANEL_TIMEOUT },
      );

      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(enabledButton);

      // Right after a resend the button is disabled again with a fresh ~60s countdown —
      // reading a poll's absolute `resendAvailableAt`, never a locally-restarted timer.
      expect(
        await screen.findByRole("button", { name: /resend code \(\d:\d\d\)/i }),
      ).toBeDisabled();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );

  it(
    "runs out of resends after three, disabling the resend affordance entirely",
    async () => {
      await reachCodePanel();
      await screen.findByRole("button", { name: /resend code/i });

      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      for (let i = 0; i < 3; i++) {
        vi.setSystemTime(Date.now() + 61 * 1000);
        const enabledButton = await screen.findByRole(
          "button",
          { name: /^resend code$/i },
          { timeout: OTP_PANEL_TIMEOUT },
        );
        await user.click(enabledButton);
      }

      expect(await screen.findByText(/no more codes available/i)).toBeInTheDocument();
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
      expect(screen.getByText("Dashboard")).toBeInTheDocument();
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});

describe("Telegram sign-in — new Account in a system that already has one", () => {
  it(
    "creates an unverified Account and navigates to /verify-email",
    async () => {
      seedMockAccount({ displayName: "Admin", email: "admin@example.com" });
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "424242");
      await user.type(await screen.findByRole("textbox", { name: /^email$/i }), "nadia@example.com");
      await user.click(screen.getByRole("button", { name: /continue/i }));

      expect(await screen.findByText("nadia@example.com")).toBeInTheDocument();
      expect(screen.getByText(/we sent a verification link/i)).toBeInTheDocument();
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

describe("email sign-in navigates via the landing route", () => {
  it("sends an unverified Account to /verify-email", async () => {
    await authApi.register({ displayName: "Admin", email: "admin@example.com", password: "SecurePass42" });
    await authApi.register({ displayName: "Uma", email: "uma@example.com", password: "SecurePass42" });
    await authApi.logout();
    const user = userEvent.setup();
    const router = renderLoginPage("/login");

    await user.type(await screen.findByLabelText(/^email$/i, { selector: "input" }), "uma@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "SecurePass42");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByText("uma@example.com")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/verify-email");
  });
});

describe("email sign-in pending state", () => {
  it("keeps Sign in disabled with a spinner until the response arrives", async () => {
    let respond: () => void = () => {};
    const responded = new Promise<void>((resolve) => {
      respond = resolve;
    });
    server.use(
      http.post("*/api/auth/login", async () => {
        await responded;
        return rateLimitedResponse(60);
      }),
    );
    const user = userEvent.setup();
    renderLoginPage("/login");

    await user.type(await screen.findByLabelText(/^email$/i, { selector: "input" }), "uma@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "SecurePass42");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    const button = screen.getByRole("button", { name: /^sign in$/i });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");

    respond();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");
  });
});

describe("login tab memory", () => {
  it("opens the Telegram tab when ?tab=telegram is present", async () => {
    renderLoginPage("/login?tab=telegram");
    expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();
  });

  it("defaults to the Email tab otherwise", async () => {
    renderLoginPage("/login");
    expect(await screen.findByLabelText(/^email$/i, { selector: "input" })).toBeInTheDocument();
  });
});

describe("per-IP rate limits", () => {
  it("shows the wait time when email sign-in is rate limited", async () => {
    const user = userEvent.setup();
    renderLoginPage("/login");

    await user.type(
      await screen.findByLabelText(/^email$/i, { selector: "input" }),
      MOCK_RATE_LIMITED_EMAIL,
    );
    await user.type(screen.getByLabelText(/^password$/i), "whatever-password");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts — try again in 15 minutes.",
    );
  });

  it("shows the wait time when starting a Telegram Auth session is rate limited", async () => {
    // Rounds a partial minute up rather than understating the wait.
    server.use(http.post("*/api/auth/telegram/session", () => rateLimitedResponse(5)));
    renderLoginPage("/login?tab=telegram");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts — try again in 1 minute.",
    );
  });

  it(
    "shows the wait time when verifying a Telegram code is rate limited",
    async () => {
      const user = userEvent.setup();
      const input = await reachCodePanel();

      await user.type(input, "429429");

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Too many attempts — try again in 15 minutes.",
      );
    },
    OTP_PANEL_TIMEOUT + 5000,
  );
});
