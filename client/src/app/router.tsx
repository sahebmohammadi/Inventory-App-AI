import { createBrowserRouter } from "react-router";

import { ChangePasswordPage } from "@/features/auth/pages/ChangePasswordPage";
import { ForgotPasswordPage } from "@/features/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { PendingPage } from "@/features/auth/pages/PendingPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { RejectedPage } from "@/features/auth/pages/RejectedPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import { TelegramLinkConfirmPage } from "@/features/auth/pages/TelegramLinkConfirmPage";
import { VerifyEmailPage } from "@/features/auth/pages/VerifyEmailPage";

import { setNavigator } from "@/lib/navigation";

import { AppLayout } from "./shell/AppLayout";
import { AuthLayout } from "./shell/AuthLayout";
import { DashboardIndexRedirect } from "./shell/dashboardIndex";
import { PlaceholderPage } from "./shell/PlaceholderPage";

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "link-telegram", element: <TelegramLinkConfirmPage /> },
      { path: "verify-email", element: <VerifyEmailPage /> },
      { path: "pending", element: <PendingPage /> },
      { path: "rejected", element: <RejectedPage /> },
      { path: "change-password", element: <ChangePasswordPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "reset-password", element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      DashboardIndexRedirect,
      {
        path: "dashboard",
        element: <PlaceholderPage title="Dashboard" note="Arrives with Task 5a." />,
      },
      { path: "products", element: <PlaceholderPage title="Products" note="Arrives with Task 4a." /> },
      {
        path: "categories",
        element: <PlaceholderPage title="Categories" note="Arrives with Task 2." />,
      },
      {
        path: "suppliers",
        element: <PlaceholderPage title="Suppliers" note="Arrives with Task 2." />,
      },
      {
        path: "movements",
        element: <PlaceholderPage title="Stock Movements" note="Arrives with Task 4c." />,
      },
      { path: "archived", element: <PlaceholderPage title="Archived" note="Arrives with Task 4d." /> },
      { path: "users", element: <PlaceholderPage title="Users" note="Arrives with Task 3." /> },
      { path: "settings", element: <PlaceholderPage title="Settings" note="Arrives with Task 5b." /> },
      { path: "profile", element: <PlaceholderPage title="Profile" note="Arrives with Task 1d." /> },
      { path: "*", element: <PlaceholderPage title="Page not found" note="Check the address." /> },
    ],
  },
]);

setNavigator((path) => {
  if (router.state.location.pathname !== path) void router.navigate(path, { replace: true });
});
