import { createBrowserRouter } from "react-router";

import { HomePage } from "@/features/auth/pages/HomePage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { TelegramLinkConfirmPage } from "@/features/auth/pages/TelegramLinkConfirmPage";
import { VerifyEmailPage } from "@/features/auth/pages/VerifyEmailPage";

import { Layout } from "./layout";

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: <div>Inventory Manager — scaffold boots.</div>,
      },
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "home", element: <HomePage /> },
      { path: "link-telegram", element: <TelegramLinkConfirmPage /> },
      { path: "verify-email", element: <VerifyEmailPage /> },
    ],
  },
]);
