import { describe, expect, it } from "vitest";

import { landingRouteFor, postSignInRoute } from "./landingRoute";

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
  { emailVerified: true, mustChangePassword: false, status: "ACTIVE", route: "/app/dashboard" },
] as const;

describe("landingRouteFor", () => {
  it.each(cases)(
    "emailVerified=$emailVerified mustChangePassword=$mustChangePassword status=$status → $route",
    ({ emailVerified, mustChangePassword, status, route }) => {
      expect(landingRouteFor({ emailVerified, mustChangePassword, status })).toBe(route);
    },
  );
});

describe("postSignInRoute", () => {
  const admitted = { emailVerified: true, mustChangePassword: false, status: "ACTIVE" } as const;
  const pending = { ...admitted, status: "PENDING" } as const;

  it("returns to the page a Guest was sent away from", () => {
    const params = new URLSearchParams({ next: "/app/products?search=bolt" });
    expect(postSignInRoute(admitted, params)).toBe("/app/products?search=bolt");
  });

  it("sends an Account with a Gate to its Gate screen, ignoring next", () => {
    expect(postSignInRoute(pending, new URLSearchParams({ next: "/app/products" }))).toBe(
      "/pending",
    );
  });

  it("falls back to the dashboard when next is missing or unsafe", () => {
    expect(postSignInRoute(admitted, new URLSearchParams())).toBe("/app/dashboard");
    expect(postSignInRoute(admitted, new URLSearchParams({ next: "//evil.example" }))).toBe(
      "/app/dashboard",
    );
  });
});
