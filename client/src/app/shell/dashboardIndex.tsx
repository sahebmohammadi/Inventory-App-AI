import { Navigate } from "react-router";
import type { RouteObject } from "react-router";

import { APP_PATHS } from "@/lib/appPaths";

/**
 * `/` and `/app` exist only to forward whoever types a bare address on to the dashboard, so
 * there is one canonical URL for it. Exported so tests assert the same definition.
 */
export const DashboardIndexRedirect: RouteObject = {
  index: true,
  element: <Navigate to={APP_PATHS.dashboard} replace />,
};
