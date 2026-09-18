import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import * as authApi from "@/features/auth/api";
import { seedMockAccount } from "@/mocks/handlers";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { ChangePasswordPage } from "./ChangePasswordPage";

const CURRENT_PASSWORD = "CurrentPass42";
const NEW_PASSWORD = "BrandNewPass42";

describe("ChangePasswordPage voluntary mode", () => {
  it("requires the current password and shows INVALID_CREDENTIALS inline", async () => {
    seedMockAccount({
      displayName: "Val Voluntary",
      email: "val@example.com",
      password: CURRENT_PASSWORD,
      signedIn: true,
    });
    const user = userEvent.setup();
    const router = renderGatePage("/change-password", <ChangePasswordPage />);

    await user.type(await screen.findByLabelText(/new password/i), NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: /change password/i }));
    expect(await screen.findByText(/enter your current password/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/current password/i), "WrongPass42");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText(/current password is incorrect/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/change-password");
  });

  it("refreshes the session, then navigates via the landing route", async () => {
    seedMockAccount({
      displayName: "Val Voluntary",
      email: "val@example.com",
      password: CURRENT_PASSWORD,
      signedIn: true,
    });
    const authRequests = trackRequests("");
    const user = userEvent.setup();
    renderGatePage("/change-password", <ChangePasswordPage />);

    await user.type(await screen.findByLabelText(/current password/i), CURRENT_PASSWORD);
    await user.type(screen.getByLabelText(/new password/i), NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText("Stub /app/dashboard")).toBeInTheDocument();
    expect(authRequests.slice(-3)).toEqual([
      "/api/auth/password/change",
      "/api/auth/refresh",
      "/api/auth/me",
    ]);
  });
});

describe("ChangePasswordPage forced mode", () => {
  it("hides the current password and lifts the gate to the next landing route", async () => {
    seedMockAccount({
      displayName: "Fay Forced",
      email: "fay@example.com",
      status: "PENDING",
      mustChangePassword: true,
      signedIn: true,
    });
    const user = userEvent.setup();
    renderGatePage("/change-password", <ChangePasswordPage />);

    const newPassword = await screen.findByLabelText(/new password/i);
    expect(screen.queryByLabelText(/current password/i)).not.toBeInTheDocument();

    await user.type(newPassword, NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText("Stub /pending")).toBeInTheDocument();
    await expect(authApi.me()).resolves.toMatchObject({ mustChangePassword: false });
  });
});

describe("ChangePasswordPage without a password", () => {
  it("points a Telegram-only person to their profile", async () => {
    seedMockAccount({
      displayName: "Tia Telegram",
      email: "tia@example.com",
      telegramId: 123,
      hasPassword: false,
      signedIn: true,
    });

    renderGatePage("/change-password", <ChangePasswordPage />);

    expect(
      await screen.findByText(/you don't have a password yet — add one from your profile/i),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/new password/i)).not.toBeInTheDocument();
  });
});
