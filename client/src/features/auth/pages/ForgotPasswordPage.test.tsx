import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { MOCK_RATE_LIMITED_EMAIL, seedMockAccount } from "@/mocks/handlers";
import { renderGatePage, trackRequests } from "@/test/gatePages";

import { ForgotPasswordPage } from "./ForgotPasswordPage";
import { LoginPage } from "./LoginPage";

async function submitEmail(email: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/email/i), email);
  await user.click(screen.getByRole("button", { name: /send reset link/i }));
}

const GENERIC_CONFIRMATION = /if an account exists for that email, we've sent a link/i;

describe("ForgotPasswordPage", () => {
  it("shows the generic confirmation for an email with an Account", async () => {
    seedMockAccount({ displayName: "Rae Real", email: "rae@example.com" });

    renderGatePage("/forgot-password", <ForgotPasswordPage />);
    await submitEmail("rae@example.com");

    expect(await screen.findByRole("status")).toHaveTextContent(GENERIC_CONFIRMATION);
  });

  it("shows the generic confirmation for an unknown email", async () => {
    const requests = trackRequests("/password/reset/request");

    renderGatePage("/forgot-password", <ForgotPasswordPage />);
    await submitEmail("nobody@example.com");

    expect(await screen.findByRole("status")).toHaveTextContent(GENERIC_CONFIRMATION);
    expect(requests).toHaveLength(1);
  });

  it("shows how many minutes to wait after a 429", async () => {
    renderGatePage("/forgot-password", <ForgotPasswordPage />);
    await submitEmail(MOCK_RATE_LIMITED_EMAIL);

    expect(await screen.findByRole("alert")).toHaveTextContent(/try again in 60 minutes/i);
    expect(screen.queryByText(GENERIC_CONFIRMATION)).not.toBeInTheDocument();
  });

  it("is linked from the login page's “Forgot password?”", async () => {
    const user = userEvent.setup();
    const router = renderGatePage("/login", <LoginPage />, {
      routes: [{ path: "/forgot-password", element: <p>Stub /forgot-password</p> }],
    });

    await user.click(await screen.findByRole("link", { name: /forgot password\?/i }));

    expect(router.state.location.pathname).toBe("/forgot-password");
  });
});
