import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { RegisterPage } from "./RegisterPage";

function renderRegisterPage(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/register", element: <RegisterPage /> },
      { path: "/login", element: <p>Login page</p> },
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
