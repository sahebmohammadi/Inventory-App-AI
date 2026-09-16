import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";

import { useLogout, useMe } from "../hooks";
import { landingRouteFor } from "../lib/landingRoute";
import type { VerifyEmailLocationState } from "../pages/VerifyEmailPage";

/** No-token mode of `/verify-email`. Resend and change email arrive in a later task. */
export function VerifyEmailPending() {
  const navigate = useNavigate();
  const location = useLocation();
  const devMailUrl = (location.state as VerifyEmailLocationState | null)?.devMailUrl;
  const meQuery = useMe();
  const logoutMutation = useLogout();

  useEffect(() => {
    if (meQuery.isError) {
      navigate("/login", { replace: true });
    } else if (meQuery.data?.emailVerified) {
      navigate(landingRouteFor(meQuery.data), { replace: true });
    }
  }, [meQuery.isError, meQuery.data, navigate]);

  if (meQuery.isPending) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (meQuery.isError || meQuery.data.emailVerified) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4 text-center">
      <p className="text-sm text-muted-foreground">
        We sent a verification link to{" "}
        <span className="font-medium text-foreground">{meQuery.data.email}</span>. Open it to
        continue.
      </p>
      {devMailUrl && (
        <a href={devMailUrl} className="text-sm underline">
          Open verification link (dev only)
        </a>
      )}
      <Button
        variant="outline"
        disabled={logoutMutation.isPending}
        onClick={() =>
          logoutMutation.mutate(undefined, {
            onSuccess: () => navigate("/login", { replace: true }),
          })
        }
      >
        Sign out
      </Button>
    </div>
  );
}
