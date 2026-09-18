import { APP_BASE } from "@/lib/appPaths";

/** The query parameter that carries where a Guest was headed before being sent to sign in. */
export const NEXT_PARAM = "next";

/**
 * `raw` if it is a signed-in page under `/app`, otherwise `null`. Restricting it to `/app` means
 * `?next=` can never be an open redirect (no scheme, no `//host`, no backslash browsers treat as
 * `/`), and can never bounce someone back to a sign-in or Gate screen.
 */
export function safeNextPath(raw: string | null): string | null {
  if (!raw || raw.includes("\\")) return null;
  const isAppPath = raw === APP_BASE || raw.startsWith(`${APP_BASE}/`) || raw.startsWith(`${APP_BASE}?`);
  return isAppPath ? raw : null;
}

/** `/login`, remembering `url`'s path and query so sign-in can return there. */
export function loginPathWithNext(url: URL): string {
  const target = `${url.pathname}${url.search}`;
  return `/login?${new URLSearchParams({ [NEXT_PARAM]: target }).toString()}`;
}
