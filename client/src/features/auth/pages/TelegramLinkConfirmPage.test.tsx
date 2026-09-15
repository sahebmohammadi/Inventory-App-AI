import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as authApi from "@/features/auth/api";
import { seedMockAccount } from "@/mocks/handlers";

import { LoginPage } from "./LoginPage";
import { TelegramLinkConfirmPage } from "./TelegramLinkConfirmPage";

const TOKEN_ISSUE_TIMEOUT = 8000;

/** Drives the mock Telegram flow (bypassing the UI) to mint a real Link confirmation token. */
async function issueLinkConfirmationToken(email: string): Promise<string> {
  const start = await authApi.startTelegramSession();
  await new Promise((resolve) => setTimeout(resolve, 3100));
  await authApi.getTelegramSessionStatus(start.sessionId);
  const verifyRes = await authApi.verifyTelegramCode({ sessionId: start.sessionId, code: "424242" });
  if (verifyRes.status !== "AWAITING_PROFILE") {
    throw new Error(`expected AWAITING_PROFILE, got ${verifyRes.status}`);
  }
  const completeRes = await authApi.completeTelegramProfile({
    sessionId: start.sessionId,
    displayName: "New Person",
    email,
  });
  if (completeRes.status !== "AWAITING_EMAIL_CONFIRM" || !completeRes.devMailUrl) {
    throw new Error("expected AWAITING_EMAIL_CONFIRM with a dev mail URL");
  }
  return new URL(completeRes.devMailUrl).searchParams.get("token")!;
}

function renderLinkConfirmPage(token: string | null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/link-telegram", element: <TelegramLinkConfirmPage /> },
      { path: "/login", element: <LoginPage /> },
    ],
    { initialEntries: [token ? `/link-telegram?token=${token}` : "/link-telegram"] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("TelegramLinkConfirmPage", () => {
  it(
    "confirms a valid token and offers Sign in with Telegram",
    async () => {
      seedMockAccount({ displayName: "Priya Password", email: "priya@example.com" });
      const token = await issueLinkConfirmationToken("priya@example.com");

      renderLinkConfirmPage(token);

      expect(await screen.findByText(/now attached to your account/i)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /sign in with telegram/i })).toBeInTheDocument();
    },
    TOKEN_ISSUE_TIMEOUT,
  );

  it("shows an invalid-link message when no token is present", async () => {
    renderLinkConfirmPage(null);
    expect(await screen.findByText(/invalid/i)).toBeInTheDocument();
  });

  it("shows an invalid-link message for an unknown token", async () => {
    renderLinkConfirmPage("not-a-real-token");
    expect(await screen.findByText(/invalid/i)).toBeInTheDocument();
  });

  it(
    "shows an expired-link message for a token older than 30 minutes",
    async () => {
      seedMockAccount({ displayName: "Priya Password", email: "priya@example.com" });
      const token = await issueLinkConfirmationToken("priya@example.com");

      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(Date.now() + 31 * 60 * 1000);

      renderLinkConfirmPage(token);

      expect(await screen.findByText(/expired/i)).toBeInTheDocument();
    },
    TOKEN_ISSUE_TIMEOUT,
  );

  it(
    "shows an already-linked message when the Account gained a Linked Telegram since the email was sent",
    async () => {
      seedMockAccount({ displayName: "Priya Password", email: "priya@example.com" });
      const token = await issueLinkConfirmationToken("priya@example.com");
      seedMockAccount({
        displayName: "Priya Password",
        email: "priya@example.com",
        telegramId: 111_222_333,
        telegramUsername: "someone_else",
      });

      renderLinkConfirmPage(token);

      expect(await screen.findByText(/already linked/i)).toBeInTheDocument();
    },
    TOKEN_ISSUE_TIMEOUT,
  );
});
