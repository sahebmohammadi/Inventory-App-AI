import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { seedMockAccount } from "@/mocks/handlers";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { RejectedPage } from "./RejectedPage";

afterEach(() => {
  vi.useRealTimers();
});

describe("RejectedPage", () => {
  it("shows the reason and sign out, and makes no polling requests", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    seedMockAccount({
      displayName: "Rex Rejected",
      email: "rex@example.com",
      status: "REJECTED",
      statusReason: "Not part of the warehouse team",
      signedIn: true,
    });
    const meRequests = trackRequests("/auth/me");

    renderGatePage("/rejected", <RejectedPage />);

    expect(await screen.findByText("Not part of the warehouse team")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);

    expect(meRequests).toHaveLength(1);
  });
});
