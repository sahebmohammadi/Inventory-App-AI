import type { ErrorCode } from "@inventory/shared";
import { isAxiosError } from "axios";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";

/** Why a reset link can't be used — from a failed check or complete — with a way to get a new one. */
export function ResetLinkProblem({ error }: { error: unknown }) {
  const code: unknown = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
  const message =
    (code as ErrorCode | undefined) === "TOKEN_EXPIRED"
      ? "This reset link has expired."
      : "This reset link is invalid or has already been used.";

  return (
    <div className="flex flex-col gap-4 text-center">
      <p role="alert" className="text-sm text-destructive">
        {message}
      </p>
      <Button asChild>
        <Link to="/forgot-password">Request a new link</Link>
      </Button>
    </div>
  );
}
