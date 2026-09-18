import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import * as authApi from "@/features/auth/api";
import { rateLimitedResponse } from "@/mocks/handlers";
import { server } from "@/mocks/server";

import { VerifyEmailPage } from "./VerifyEmailPage";

const PASSWORD = "SecurePass42";

/** Registers a bootstrap admin, then a second (unverified, PENDING) Account that stays signed in. */
async function registerUnverifiedAccount(email = "sam@example.com") {
  await authApi.register({ displayName: "Admin", email: "admin@example.com", password: PASSWORD });
  const { devMailUrl } = await authApi.register({
    displayName: "Sam Staff",
    email,
    password: PASSWORD,
  });
  return { devMailUrl: devMailUrl!, token: new URL(devMailUrl!).searchParams.get("token")! };
}

function renderVerifyEmailPage(entry: string | { pathname: string; state: unknown }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/verify-email", element: <VerifyEmailPage /> },
      { path: "/login", element: <p>Login page</p> },
      { path: "/pending", element: <p>Pending page</p> },
      { path: "/app/dashboard", element: <p>Home page</p> },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Records every refresh call — the automatic refresh-and-redirect would make one. */
function trackRefreshRequests(): string[] {
  const refreshes: string[] = [];
  const onRequest = ({ request }: { request: Request }) => {
    if (new URL(request.url).pathname.endsWith("/auth/refresh")) refreshes.push(request.url);
  };
  server.events.on("request:start", onRequest);
  onTestFinished(() => server.events.removeListener("request:start", onRequest));
  return refreshes;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("VerifyEmailPage without a token", () => {
  it("shows the address the link went to, the dev link, and sign out", async () => {
    const { devMailUrl } = await registerUnverifiedAccount();

    renderVerifyEmailPage({ pathname: "/verify-email", state: { devMailUrl } });

    expect(await screen.findByText("sam@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /verification link/i })).toHaveAttribute(
      "href",
      devMailUrl,
    );
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
  });

  it("shows no dev link when none was handed over", async () => {
    await registerUnverifiedAccount();

    renderVerifyEmailPage("/verify-email");

    expect(await screen.findByText("sam@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /verification link/i })).not.toBeInTheDocument();
  });
});

describe("VerifyEmailPage resend and change email", () => {
  it("resends the link and shows the new dev link", async () => {
    const { devMailUrl } = await registerUnverifiedAccount();
    const user = userEvent.setup();
    renderVerifyEmailPage({ pathname: "/verify-email", state: { devMailUrl } });

    await user.click(await screen.findByRole("button", { name: /resend email/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/new verification link/i);
    const newLink = screen.getByRole("link", { name: /verification link/i });
    expect(newLink).not.toHaveAttribute("href", devMailUrl);
    const newToken = new URL(newLink.getAttribute("href")!).searchParams.get("token")!;
    await expect(authApi.verifyEmail({ token: newToken })).resolves.toEqual({ verified: true });
  });

  it("keeps resend disabled with a countdown from retryAfter after a 429", async () => {
    await registerUnverifiedAccount();
    server.use(http.post("*/api/auth/email/verify/resend", () => rateLimitedResponse(90)));
    const user = userEvent.setup();
    renderVerifyEmailPage("/verify-email");

    await user.click(await screen.findByRole("button", { name: /resend email/i }));

    const button = await screen.findByRole("button", { name: /resend email \(1:(30|29)\)/i });
    expect(button).toBeDisabled();
  });

  it("changes the email, showing the new address and dev link", async () => {
    await registerUnverifiedAccount("typo@example.con");
    const user = userEvent.setup();
    renderVerifyEmailPage("/verify-email");

    await user.click(await screen.findByRole("button", { name: /change my email/i }));
    const input = screen.getByLabelText(/new email/i);
    await user.clear(input);
    await user.type(input, "fixed@example.com");
    await user.click(screen.getByRole("button", { name: /update email/i }));

    expect(await screen.findByText("fixed@example.com")).toBeInTheDocument();
    expect(screen.queryByText("typo@example.con")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/email updated/i);
    expect(screen.getByRole("link", { name: /verification link/i })).toBeInTheDocument();
    await expect(authApi.me()).resolves.toMatchObject({ email: "fixed@example.com" });
  });

  it("shows the duplicate-email error when the address belongs to another Account", async () => {
    await registerUnverifiedAccount();
    const user = userEvent.setup();
    renderVerifyEmailPage("/verify-email");

    await user.click(await screen.findByRole("button", { name: /change my email/i }));
    const input = screen.getByLabelText(/new email/i);
    await user.clear(input);
    await user.type(input, "admin@example.com");
    const form = input.closest("form")!;
    await user.click(within(form).getByRole("button", { name: /update email/i }));

    expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
    expect(screen.getByText("sam@example.com")).toBeInTheDocument();
  });
});

describe("VerifyEmailPage with a token", () => {
  it("refreshes the session and navigates to the landing route when signed in", async () => {
    const { token } = await registerUnverifiedAccount();
    const refreshSpy = vi.spyOn(authApi, "refreshSession");

    const router = renderVerifyEmailPage(`/verify-email?token=${token}`);

    expect(await screen.findByText("Pending page")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/pending");
    expect(refreshSpy).toHaveBeenCalled();
  });

  it("shows “Email verified — sign in” when signed out", async () => {
    const { token } = await registerUnverifiedAccount();
    await authApi.logout();

    const router = renderVerifyEmailPage(`/verify-email?token=${token}`);

    expect(await screen.findByText(/email verified — sign in/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/verify-email");
  });

  it("shows an invalid-link message without redirecting to /login", async () => {
    const refreshes = trackRefreshRequests();

    const router = renderVerifyEmailPage("/verify-email?token=not-a-real-token");

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid/i);
    expect(router.state.location.pathname).toBe("/verify-email");
    expect(refreshes).toHaveLength(0);
  });

  it("shows an expired-link message after 24 hours without redirecting to /login", async () => {
    const { token } = await registerUnverifiedAccount();
    await authApi.logout();
    const refreshes = trackRefreshRequests();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1000);

    const router = renderVerifyEmailPage(`/verify-email?token=${token}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(/expired/i);
    expect(router.state.location.pathname).toBe("/verify-email");
    expect(refreshes).toHaveLength(0);
  });

  it("refuses a link that was already used", async () => {
    const { token } = await registerUnverifiedAccount();
    await authApi.verifyEmail({ token });

    renderVerifyEmailPage(`/verify-email?token=${token}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid or has already been used/i);
  });
});
