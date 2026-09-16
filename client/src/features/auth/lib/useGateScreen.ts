import { useEffect } from "react";
import { useNavigate } from "react-router";

import { useMe } from "../hooks";
import { landingRouteFor, type LandingRoute } from "./landingRoute";

/**
 * Loads "me" for a gate screen and moves the person on as soon as the screen no longer applies:
 * to `/login` when signed out, or to their landing route once their Account state changes.
 * `user` is only set while this screen is the right one to show.
 */
export function useGateScreen(screen: LandingRoute, options: { refetchInterval?: number } = {}) {
  const navigate = useNavigate();
  const meQuery = useMe(options);
  const landingRoute = meQuery.data ? landingRouteFor(meQuery.data) : undefined;

  useEffect(() => {
    if (meQuery.isError) {
      navigate("/login", { replace: true });
    } else if (landingRoute && landingRoute !== screen) {
      navigate(landingRoute, { replace: true });
    }
  }, [meQuery.isError, landingRoute, screen, navigate]);

  return {
    isPending: meQuery.isPending,
    user: !meQuery.isError && landingRoute === screen ? meQuery.data : undefined,
  };
}
