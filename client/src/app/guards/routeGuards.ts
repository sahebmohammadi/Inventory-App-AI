import type { QueryClient } from "@tanstack/react-query";
import { can } from "@inventory/shared";
import type { Permission, User } from "@inventory/shared";
import { data, redirect } from "react-router";
import type { LoaderFunction, MiddlewareFunction } from "react-router";

import { meQueryOptions } from "@/features/auth/hooks";
import { landingRouteFor } from "@/features/auth/lib/landingRoute";
import { loginPathWithNext } from "@/features/auth/lib/nextPath";
import { settingsQueryOptions } from "@/features/settings/hooks";
import { APP_PATHS } from "@/lib/appPaths";

export type RouteGuards = ReturnType<typeof createRouteGuards>;

/**
 * Route middleware deciding who may see which page, before anything renders. Every guard asks
 * the same cached "who am I?" query the components use, so a guard and the page it lets through
 * never disagree about the session. The server's guard chain stays the real boundary; these only
 * keep people off screens that would just fail.
 */
export function createRouteGuards(queryClient: QueryClient) {
  /**
   * The signed-in Account, or `null` for a Guest. A good cached answer is used straight away and
   * revalidated in the background, so navigating never waits on the network; with no answer yet
   * (cold load, or the last check failed) it waits for one.
   */
  async function sessionUser(): Promise<User | null> {
    const cached = queryClient.getQueryState(meQueryOptions.queryKey);
    if (cached?.status === "success") {
      void queryClient.query(meQueryOptions).catch(() => undefined);
      return cached.data ?? null;
    }
    try {
      return await queryClient.query(meQueryOptions);
    } catch {
      return null;
    }
  }

  /** Guest-only pages: a signed-in person goes where they belong instead. */
  const requireGuest: MiddlewareFunction = async () => {
    const user = await sessionUser();
    if (user) throw redirect(landingRouteFor(user));
  };

  /**
   * A Guest is sent to sign in, remembering where they were headed. `/verify-email?token=` is
   * exempt: the emailed link is proof on its own, and is often opened on another device.
   */
  const requireSignedIn: MiddlewareFunction = async ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname === "/verify-email" && url.searchParams.has("token")) return;
    if (!(await sessionUser())) throw redirect(loginPathWithNext(url));
  };

  /** App pages: an Account with a Gate is sent to its Gate screen. Assumes `requireSignedIn` ran. */
  const requireNoGate: MiddlewareFunction = async () => {
    const user = await sessionUser();
    if (!user) return;
    const landingRoute = landingRouteFor(user);
    if (landingRoute !== APP_PATHS.dashboard) throw redirect(landingRoute);
  };

  /**
   * App pages: Settings (currency, low-stock threshold) load before the page renders, so money
   * and stock badges never show a guessed value. A failed load doesn't block navigation — the
   * components that need Settings show a skeleton and retry through their own query.
   */
  const loadSettings: MiddlewareFunction = async () => {
    await queryClient.ensureQueryData(settingsQueryOptions).catch(() => undefined);
  };

  /**
   * Gated pages answer 403 rather than redirecting, so the URL stays put and the route's own
   * `ErrorBoundary` (`NoAccessBoundary`) explains it inside the shell. This one is a `loader`, not
   * middleware: an error thrown by middleware skips to the highest route with a loader, while a
   * loader's error lands on the nearest boundary.
   *
   * Access comes from the permission map, never from a Role read here (root CLAUDE.md rule 6).
   */
  function requirePermission(permission: Permission): LoaderFunction {
    return async () => {
      const user = await sessionUser();
      if (!user || !can(user.role, permission)) throw data(null, { status: 403 });
      return null;
    };
  }

  return { requireGuest, requireSignedIn, requireNoGate, loadSettings, requirePermission };
}
