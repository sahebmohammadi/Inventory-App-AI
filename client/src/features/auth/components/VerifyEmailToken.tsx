import { useEffect } from "react";
import type { ErrorCode } from "@inventory/shared";
import { isAxiosError } from "axios";
import { Link, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";

import { useVerifyEmail } from "../hooks";
import { landingRouteFor } from "../lib/landingRoute";

const ERROR_MESSAGES: Partial<Record<ErrorCode, string>> = {
  TOKEN_INVALID: "This verification link is invalid or has already been used.",
  TOKEN_EXPIRED: "This verification link has expired. Sign in to get a new one.",
};

/** Token mode of `/verify-email`. */
export function VerifyEmailToken({ token }: { token: string }) {
  const navigate = useNavigate();
  const verifyMutation = useVerifyEmail();

  useEffect(() => {
    verifyMutation.mutate(
      { token },
      {
        onSuccess: (result) => {
          if (result.signedIn) {
            navigate(landingRouteFor(result.user), { replace: true });
          }
        },
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (verifyMutation.isError) {
    const error = verifyMutation.error;
    const code: unknown = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
    return (
      <div className="flex flex-col gap-4 text-center">
        <p role="alert" className="text-sm text-destructive">
          {ERROR_MESSAGES[code as ErrorCode] ?? "Could not verify your email. Please try again."}
        </p>
        <Button asChild variant="outline">
          <Link to="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  if (verifyMutation.isSuccess && !verifyMutation.data.signedIn) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <p className="text-sm text-muted-foreground">Email verified — sign in to continue.</p>
        <Button asChild>
          <Link to="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return <p className="text-sm text-muted-foreground">Verifying…</p>;
}
