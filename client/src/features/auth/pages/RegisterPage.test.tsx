import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import * as authApi from "@/features/auth/api";
import { MOCK_RATE_LIMITED_EMAIL } from "@/mocks/handlers";

import { PlaceholderPage } from "@/app/shell/PlaceholderPage";
import { RegisterPage } from "./RegisterPage";
import { VerifyEmailPage } from "./VerifyEmailPage";

function renderRegisterPage(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/register", element: <RegisterPage /> },
      { path: "/login", element: <p>Login page</p> },
      { path: "/app/dashboard", element: <PlaceholderPage title="Dashboard" /> },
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

describe("register page tabs", () => {
  it("defaults to the Email tab", async () => {
    renderRegisterPage("/register");
    expect(await screen.findByText("Create an account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create account/i })).toBeInTheDocument();
  });

  it("signs up with Telegram on the register page itself when ?tab=telegram is present", async () => {
    const router = renderRegisterPage("/register?tab=telegram");
    expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();
    expect(screen.getByText("Create an account")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/register");
  });

  it("switches to the Telegram tab without leaving the page", async () => {
    const user = userEvent.setup();
    const router = renderRegisterPage("/register");

    await user.click(await screen.findByRole("tab", { name: /telegram/i }));

    expect(await screen.findByText(/scan the qr code/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/register");
  });
});

async function submitRegistration(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(await screen.findByLabelText(/^name$/i), "Rita Register");
  await user.type(screen.getByLabelText(/^email$/i, { selector: "input" }), email);
  await user.type(screen.getByLabelText(/^password$/i), "SecurePass42");
  await user.type(screen.getByLabelText(/confirm password/i), "SecurePass42");
  await user.click(screen.getByRole("button", { name: /create account/i }));
}

describe("after registering", () => {
  it("sends the first (verified, active) Account home", async () => {
    const user = userEvent.setup();
    const router = renderRegisterPage("/register");

    await submitRegistration(user, "first@example.com");

    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/app/dashboard");
  });

  it("sends a later (unverified) Account to /verify-email with its address and the dev link", async () => {
    await authApi.register({ displayName: "Admin", email: "admin@example.com", password: "SecurePass42" });
    await authApi.logout();
    const user = userEvent.setup();
    const router = renderRegisterPage("/register");

    await submitRegistration(user, "rita@example.com");

    expect(await screen.findByText("rita@example.com")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/verify-email");
    expect(screen.getByRole("link", { name: /verification link/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/verify-email?token="),
    );
  });
});

describe("registration rate limit", () => {
  it("shows the wait time when registration is rate limited", async () => {
    const user = userEvent.setup();
    renderRegisterPage("/register");

    await user.type(await screen.findByLabelText(/^name$/i), "Rita Register");
    await user.type(
      screen.getByLabelText(/^email$/i, { selector: "input" }),
      MOCK_RATE_LIMITED_EMAIL,
    );
    await user.type(screen.getByLabelText(/^password$/i), "SecurePass42");
    await user.type(screen.getByLabelText(/confirm password/i), "SecurePass42");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts — try again in 60 minutes.",
    );
  });
});
