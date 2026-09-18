import { Navigate } from "react-router";
import type { RouteObject } from "react-router";

/** The dashboard's canonical address. */
export const DASHBOARD_PATH = "/dashboard";

/**
 * `/` exists only to forward whoever types the bare address on to the dashboard, so there is
 * one canonical URL for it. Shared with the tests so both assert one definition.
 */
export const DashboardIndexRedirect: RouteObject = {
  index: true,
  element: <Navigate to={DASHBOARD_PATH} replace />,
};
