import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as authApi from "@/features/auth/api";
import { issueMockPasswordResetLink, seedMockAccount } from "@/mocks/handlers";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { LoginPage } from "./LoginPage";
import { ResetPasswordPage } from "./ResetPasswordPage";

const NEW_PASSWORD = "BrandNewPass42";

function seedResetLink(options: { signedIn?: boolean } = {}) {
  seedMockAccount({
    displayName: "Rae Reset",
    email: "rae@example.com",
    password: "OldPassword42",
    mustChangePassword: true,
    signedIn: options.signedIn,
  });
  const link = issueMockPasswordResetLink("rae@example.com");
  return `/reset-password${new URL(link).search}`;
}

/** Renders the reset page with the real login page, so the notice after success is visible. */
function renderResetPage(path: string) {
  return renderGatePage("/reset-password", <ResetPasswordPage />, {
    initialEntry: path,
    routes: [{ path: "/login", element: <LoginPage /> }],
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ResetPasswordPage link check", () => {
  it("reports an invalid link with a way to request a new one, without refreshing", async () => {
    const refreshes = trackRequests("/auth/refresh");

    const router = renderResetPage("/reset-password?token=not-a-real-token");

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid or has already been used/i);
    expect(screen.getByRole("link", { name: /request a new link/i })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    expect(screen.queryByLabelText(/new password/i)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reset-password");
    expect(refreshes).toHaveLength(0);
  });

  it("reports an expired link after 60 minutes", async () => {
    const path = seedResetLink();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(Date.now() + 60 * 60 * 1000 + 1000);

    renderResetPage(path);

    expect(await screen.findByRole("alert")).toHaveTextContent(/expired/i);
    expect(screen.getByRole("link", { name: /request a new link/i })).toBeInTheDocument();
  });

  it("treats a missing token as an invalid link", async () => {
    renderResetPage("/reset-password");

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid/i);
  });
});

describe("ResetPasswordPage form", () => {
  it("gives live policy feedback while typing", async () => {
    const user = userEvent.setup();
    renderResetPage(seedResetLink());

    const input = await screen.findByLabelText(/new password/i);
    await user.type(input, "short1");
    expect(await screen.findByText("Password must be at least 10 characters")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "onlyletterspassword");
    expect(await screen.findByText("Password must contain at least one digit")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, NEW_PASSWORD);
    expect(screen.queryByText(/^Password must/)).not.toBeInTheDocument();
  });

  it("requires the confirmation to match", async () => {
    const user = userEvent.setup();
    renderResetPage(seedResetLink());

    await user.type(await screen.findByLabelText(/new password/i), NEW_PASSWORD);
    await user.type(screen.getByLabelText(/confirm password/i), "SomethingElse42");
    await user.click(screen.getByRole("button", { name: /set new password/i }));

    expect(await screen.findByText(/passwords must match/i)).toBeInTheDocument();
  });

  it("on success clears the session and lands on /login with the notice", async () => {
    const path = seedResetLink({ signedIn: true });
    const refreshes = trackRequests("/auth/refresh");
    const user = userEvent.setup();
    const router = renderResetPage(path);

    await user.type(await screen.findByLabelText(/new password/i), NEW_PASSWORD);
    await user.type(screen.getByLabelText(/confirm password/i), NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: /set new password/i }));

    expect(await screen.findByRole("status")).toHaveTextContent("Password updated — sign in");
    expect(router.state.location.pathname).toBe("/login");
    expect(refreshes).toHaveLength(0);
    await expect(authApi.me()).rejects.toMatchObject({ response: { status: 401 } });
    await expect(
      authApi.login({ email: "rae@example.com", password: NEW_PASSWORD }),
    ).resolves.toMatchObject({ mustChangePassword: false });
  });

  it("shows the link problem when the link was used in the meantime", async () => {
    const path = seedResetLink();
    const token = new URLSearchParams(path.split("?")[1]).get("token")!;
    const user = userEvent.setup();
    renderResetPage(path);

    const input = await screen.findByLabelText(/new password/i);
    await authApi.completePasswordReset({ token, newPassword: "UsedElsewhere42" });
    await user.type(input, NEW_PASSWORD);
    await user.type(screen.getByLabelText(/confirm password/i), NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: /set new password/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid or has already been used/i);
  });
});
