import { describe, expect, it } from "vitest";

import { landingRouteFor } from "./landingRoute";

// Every combination of the three inputs, spelled out so precedence is visible row by row.
const cases = [
  { emailVerified: false, mustChangePassword: false, status: "ACTIVE", route: "/verify-email" },
  { emailVerified: false, mustChangePassword: false, status: "PENDING", route: "/verify-email" },
  { emailVerified: false, mustChangePassword: false, status: "REJECTED", route: "/verify-email" },
  { emailVerified: false, mustChangePassword: true, status: "ACTIVE", route: "/verify-email" },
  { emailVerified: false, mustChangePassword: true, status: "PENDING", route: "/verify-email" },
  { emailVerified: false, mustChangePassword: true, status: "REJECTED", route: "/verify-email" },
  { emailVerified: true, mustChangePassword: true, status: "ACTIVE", route: "/change-password" },
  { emailVerified: true, mustChangePassword: true, status: "PENDING", route: "/change-password" },
  { emailVerified: true, mustChangePassword: true, status: "REJECTED", route: "/change-password" },
  { emailVerified: true, mustChangePassword: false, status: "REJECTED", route: "/rejected" },
  { emailVerified: true, mustChangePassword: false, status: "PENDING", route: "/pending" },
  { emailVerified: true, mustChangePassword: false, status: "ACTIVE", route: "/dashboard" },
] as const;

describe("landingRouteFor", () => {
  it.each(cases)(
    "emailVerified=$emailVerified mustChangePassword=$mustChangePassword status=$status → $route",
    ({ emailVerified, mustChangePassword, status, route }) => {
      expect(landingRouteFor({ emailVerified, mustChangePassword, status })).toBe(route);
    },
  );
});
