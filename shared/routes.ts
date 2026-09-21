/**
 * Route path constants, mounted under `/api` by the server (the client's axios baseURL is the
 * API server's origin + `/api`; that origin is not the server's `APP_URL`, which is the client
 * app's public URL). One source of truth so neither side hardcodes a path string that can
 * drift from the other. Paths with `:param` are functions; static paths are strings.
 */
export const ROUTES = {
  auth: {
    register: "/auth/register",
    login: "/auth/login",
    telegramSession: "/auth/telegram/session",
    telegramSessionStatus: (id: string) => `/auth/telegram/session/${id}`,
    telegramVerify: "/auth/telegram/verify",
    telegramComplete: "/auth/telegram/complete",
    telegramResend: "/auth/telegram/resend",
    telegramLinkSession: "/auth/telegram/link/session",
    telegramLinkConfirm: "/auth/telegram/link/confirm",
    emailVerify: "/auth/email/verify",
    emailVerifyResend: "/auth/email/verify/resend",
    email: "/auth/email",
    passwordResetRequest: "/auth/password/reset/request",
    passwordResetCheck: "/auth/password/reset/check",
    passwordResetComplete: "/auth/password/reset/complete",
    passwordChange: "/auth/password/change",
    passwordSet: "/auth/password/set",
    refresh: "/auth/refresh",
    logout: "/auth/logout",
    logoutAll: "/auth/logout-all",
    sessions: "/auth/sessions",
    me: "/auth/me",
    profile: "/auth/profile",
    credential: (method: "password" | "telegram") => `/auth/credentials/${method}`,
  },
  telegram: {
    webhook: "/telegram/webhook",
  },
  categories: {
    list: "/categories",
    byId: (id: string) => `/categories/${id}`,
  },
  suppliers: {
    list: "/suppliers",
    byId: (id: string) => `/suppliers/${id}`,
  },
  products: {
    list: "/products",
    byId: (id: string) => `/products/${id}`,
    archive: (id: string) => `/products/${id}/archive`,
    restore: (id: string) => `/products/${id}/restore`,
    bulkSupplier: "/products/bulk/supplier",
    movements: (id: string) => `/products/${id}/movements`,
  },
  movements: {
    list: "/movements",
    authors: "/movements/authors",
  },
  dashboard: {
    summary: "/dashboard/summary",
    series: "/dashboard/series",
    alerts: "/dashboard/alerts",
  },
  settings: {
    root: "/settings",
  },
  users: {
    list: "/users",
    byId: (id: string) => `/users/${id}`,
    passwordTemp: (id: string) => `/users/${id}/password/temp`,
    verifyManually: (id: string) => `/users/${id}/email/verify-manually`,
    verifyResend: (id: string) => `/users/${id}/email/verify/resend`,
    unlinkTelegram: (id: string) => `/users/${id}/credentials/telegram`,
  },
  admin: {
    reconcile: "/admin/reconcile",
  },
} as const;
