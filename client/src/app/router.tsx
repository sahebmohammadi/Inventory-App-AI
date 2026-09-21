import type { QueryClient } from "@tanstack/react-query";
import { createBrowserRouter } from "react-router";
import type { RouteObject } from "react-router";

import { ChangePasswordPage } from "@/features/auth/pages/ChangePasswordPage";
import { ForgotPasswordPage } from "@/features/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { PendingPage } from "@/features/auth/pages/PendingPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { RejectedPage } from "@/features/auth/pages/RejectedPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import { TelegramLinkConfirmPage } from "@/features/auth/pages/TelegramLinkConfirmPage";
import { VerifyEmailPage } from "@/features/auth/pages/VerifyEmailPage";
import { CategoriesPage } from "@/features/catalog/pages/CategoriesPage";
import { SuppliersPage } from "@/features/catalog/pages/SuppliersPage";
import { MovementsPage } from "@/features/movements/pages/MovementsPage";
import { ArchivedPage } from "@/features/products/pages/ArchivedPage";
import { ProductsPage } from "@/features/products/pages/ProductsPage";
import { ProfilePage } from "@/features/profile/pages/ProfilePage";
import { SettingsPage } from "@/features/settings/pages/SettingsPage";
import { UsersPage } from "@/features/users/pages/UsersPage";
import { APP_BASE, APP_PATHS } from "@/lib/appPaths";
import { setNavigator } from "@/lib/navigation";

import { FullPageSkeleton } from "./guards/FullPageSkeleton";
import { NoAccessBoundary } from "./guards/NoAccessBoundary";
import { createRouteGuards } from "./guards/routeGuards";
import { AppLayout } from "./shell/AppLayout";
import { AuthLayout } from "./shell/AuthLayout";
import { DashboardIndexRedirect } from "./shell/dashboardIndex";
import { NotFoundPage } from "./shell/NotFoundPage";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { crumb } from "./shell/routeBreadcrumbs";

/**
 * The whole route tree, grouped by who may see each page. Built from a `QueryClient` so the
 * guards share the app's session cache — and tests can hand in their own.
 */
export function createAppRoutes(queryClient: QueryClient): RouteObject[] {
  const { requireGuest, requireSignedIn, requireNoGate, loadSettings, requirePermission } =
    createRouteGuards(queryClient);

  return [
    {
      element: <AuthLayout />,
      children: [
        {
          // Guest-only: a signed-in person is sent on to where they belong.
          middleware: [requireGuest],
          HydrateFallback: FullPageSkeleton,
          children: [
            { path: "login", element: <LoginPage /> },
            { path: "register", element: <RegisterPage /> },
            { path: "forgot-password", element: <ForgotPasswordPage /> },
          ],
        },
        {
          // Gate screens: need a session; each page moves the person on once its Gate clears.
          middleware: [requireSignedIn],
          HydrateFallback: FullPageSkeleton,
          children: [
            { path: "verify-email", element: <VerifyEmailPage /> },
            { path: "change-password", element: <ChangePasswordPage /> },
            { path: "pending", element: <PendingPage /> },
            { path: "rejected", element: <RejectedPage /> },
          ],
        },
        // Emailed-link pages: the token in the link is the proof, signed in or not.
        { path: "reset-password", element: <ResetPasswordPage /> },
        { path: "link-telegram", element: <TelegramLinkConfirmPage /> },
      ],
    },
    DashboardIndexRedirect,
    {
      path: APP_BASE,
      element: <AppLayout />,
      handle: crumb("Dashboard", APP_PATHS.dashboard),
      middleware: [requireSignedIn, requireNoGate, loadSettings],
      HydrateFallback: FullPageSkeleton,
      children: [
        DashboardIndexRedirect,
        {
          path: "dashboard",
          element: <PlaceholderPage title="Dashboard" note="Arrives with Task 5b." />,
        },
        {
          path: "products",
          handle: crumb("Products"),
          element: <ProductsPage />,
        },
        {
          path: "categories",
          handle: crumb("Categories"),
          element: <CategoriesPage />,
        },
        {
          path: "suppliers",
          handle: crumb("Suppliers"),
          element: <SuppliersPage />,
        },
        {
          path: "movements",
          handle: crumb("Stock Movements"),
          element: <MovementsPage />,
        },
        {
          path: "archived",
          handle: crumb("Archived"),
          element: <ArchivedPage />,
        },
        {
          // Each gated page names the Permission it needs, rather than sharing one "admins only".
          ErrorBoundary: NoAccessBoundary,
          children: [
            {
              path: "users",
              handle: crumb("Users"),
              loader: requirePermission("users:manage"),
              element: <UsersPage />,
            },
            {
              path: "settings",
              handle: crumb("Settings"),
              loader: requirePermission("settings:edit"),
              element: <SettingsPage />,
            },
          ],
        },
        {
          path: "profile",
          handle: crumb("Profile"),
          element: <ProfilePage />,
        },
        { path: "*", element: <NotFoundPage />, handle: crumb("Page not found") },
      ],
    },
    {
      // Unknown addresses outside /app get the same guards and the signed-in 404.
      element: <AppLayout />,
      handle: crumb("Dashboard", APP_PATHS.dashboard),
      middleware: [requireSignedIn, requireNoGate],
      HydrateFallback: FullPageSkeleton,
      children: [{ path: "*", element: <NotFoundPage />, handle: crumb("Page not found") }],
    },
  ];
}

/**
 * The app's browser router. A function rather than a module-level constant so importing this
 * file (as the route tests do) never creates a router or rewires `navigateTo`.
 */
export function createAppRouter(queryClient: QueryClient) {
  const router = createBrowserRouter(createAppRoutes(queryClient));
  setNavigator((path) => {
    if (router.state.location.pathname !== path) void router.navigate(path, { replace: true });
  });
  return router;
}
