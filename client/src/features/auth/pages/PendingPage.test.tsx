import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { PENDING_POLL_INTERVAL_MS, PendingPage } from "./PendingPage";

afterEach(() => {
  vi.useRealTimers();
});

describe("PendingPage", () => {
  it("polls me every 15 seconds and navigates once the Account is ACTIVE", async () => {
    expect(PENDING_POLL_INTERVAL_MS).toBe(15_000);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pendingUser = seedMockAccount({
      displayName: "Pat Pending",
      email: "pat@example.com",
      status: "PENDING",
      signedIn: true,
    });
    const meRequests = trackRequests("/auth/me");

    const router = renderGatePage("/pending", <PendingPage />);

    expect(await screen.findByText(/an admin needs to approve it/i)).toBeInTheDocument();
    expect(meRequests).toHaveLength(1);

    server.use(
      http.get("*/api/auth/me", () =>
        HttpResponse.json({ data: { ...pendingUser, status: "ACTIVE" } }),
      ),
    );
    await vi.advanceTimersByTimeAsync(PENDING_POLL_INTERVAL_MS - 1000);
    expect(meRequests).toHaveLength(1);
    expect(router.state.location.pathname).toBe("/pending");

    await vi.advanceTimersByTimeAsync(1000);

    expect(await screen.findByText("Stub /app/dashboard")).toBeInTheDocument();
    expect(meRequests).toHaveLength(2);
  });

  it("navigates straight to the landing route when the Account isn't pending", async () => {
    seedMockAccount({ displayName: "Ada Active", email: "ada@example.com", signedIn: true });

    const router = renderGatePage("/pending", <PendingPage />);

    expect(await screen.findByText("Stub /app/dashboard")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/app/dashboard");
  });

  it("signs out to /login", async () => {
    seedMockAccount({
      displayName: "Pat Pending",
      email: "pat@example.com",
      status: "PENDING",
      signedIn: true,
    });
    const user = userEvent.setup();
    renderGatePage("/pending", <PendingPage />);

    await user.click(await screen.findByRole("button", { name: /sign out/i }));

    expect(await screen.findByText("Stub /login")).toBeInTheDocument();
  });
});
