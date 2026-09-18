import type { User } from "@inventory/shared";

export type LandingRoute =
  "/verify-email" | "/change-password" | "/rejected" | "/pending" | "/dashboard";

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
  return "/dashboard";
}
