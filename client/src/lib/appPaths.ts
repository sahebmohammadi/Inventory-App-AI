/** Every signed-in page lives under this prefix; sign-in and gate screens stay at the root. */
export const APP_BASE = "/app";

/** Canonical addresses of the signed-in pages, so no component hardcodes one. */
export const APP_PATHS = {
  dashboard: `${APP_BASE}/dashboard`,
  products: `${APP_BASE}/products`,
  categories: `${APP_BASE}/categories`,
  suppliers: `${APP_BASE}/suppliers`,
  movements: `${APP_BASE}/movements`,
  archived: `${APP_BASE}/archived`,
  users: `${APP_BASE}/users`,
  settings: `${APP_BASE}/settings`,
  profile: `${APP_BASE}/profile`,
} as const;
