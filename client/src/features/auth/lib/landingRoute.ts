import type { User } from "@inventory/shared";

import { APP_PATHS } from "@/lib/appPaths";

import { NEXT_PARAM, safeNextPath } from "./nextPath";

export type LandingRoute =
  | "/verify-email"
  | "/change-password"
  | "/rejected"
  | "/pending"
  | typeof APP_PATHS.dashboard;

/**
 * Where a signed-in person belongs, checked in precedence order: unverified → forced password
 * change → rejected → pending → dashboard. The first blocker wins, so the most relevant screen
 * shows.
 */
export function landingRouteFor(
  user: Pick<User, "emailVerified" | "mustChangePassword" | "status">,
): LandingRoute {
  if (!user.emailVerified) return "/verify-email";
  if (user.mustChangePassword) return "/change-password";
  if (user.status === "REJECTED") return "/rejected";
  if (user.status === "PENDING") return "/pending";
  return APP_PATHS.dashboard;
}

type LandingUser = Parameters<typeof landingRouteFor>[0];

/**
 * Where to go right after signing in: back to the page a Guest was sent away from (`?next=`),
 * but only once the Account has no Gate — otherwise its Gate screen, like any other sign-in.
 */
export function postSignInRoute(user: LandingUser, searchParams: URLSearchParams): string {
  const landingRoute = landingRouteFor(user);
  if (landingRoute !== APP_PATHS.dashboard) return landingRoute;
  return safeNextPath(searchParams.get(NEXT_PARAM)) ?? landingRoute;
}
