import { createBrowserRouter } from "react-router";

import { ChangePasswordPage } from "@/features/auth/pages/ChangePasswordPage";
import { ForgotPasswordPage } from "@/features/auth/pages/ForgotPasswordPage";
import { HomePage } from "@/features/auth/pages/HomePage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { PendingPage } from "@/features/auth/pages/PendingPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { RejectedPage } from "@/features/auth/pages/RejectedPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import { TelegramLinkConfirmPage } from "@/features/auth/pages/TelegramLinkConfirmPage";
import { VerifyEmailPage } from "@/features/auth/pages/VerifyEmailPage";

import { setNavigator } from "@/lib/navigation";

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
      { path: "pending", element: <PendingPage /> },
      { path: "rejected", element: <RejectedPage /> },
      { path: "change-password", element: <ChangePasswordPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "reset-password", element: <ResetPasswordPage /> },
    ],
  },
]);

setNavigator((path) => {
  if (router.state.location.pathname !== path) void router.navigate(path, { replace: true });
});
