import { env } from "../config/env.js";

export type AppLinkPath = "/verify-email" | "/reset-password" | "/link-telegram";

/** Every emailed link is built here, from `APP_URL` — the client app's public URL (PRD §3.7). */
export function buildAppLink(path: AppLinkPath, token: string): string {
  const base = env.APP_URL.replace(/\/+$/, "");
  return `${base}${path}?token=${encodeURIComponent(token)}`;
}
