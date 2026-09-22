import { env } from "../config/env.js";

export type AppLinkPath = "/verify-email" | "/reset-password" | "/link-telegram";
export type AppPagePath = "/login" | "/app/users";

function appBase(): string {
  return env.APP_URL.replace(/\/+$/, "");
}

/** Every emailed link is built here, from `APP_URL` — the client app's public URL (PRD §3.7). */
export function buildAppLink(path: AppLinkPath, token: string): string {
  return `${appBase()}${path}?token=${encodeURIComponent(token)}`;
}

/** A plain link to a client page, for messages that point somewhere rather than prove something. */
export function buildAppPageLink(path: AppPagePath): string {
  return `${appBase()}${path}`;
}
