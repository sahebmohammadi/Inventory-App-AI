import { isRouteErrorResponse, Link, useRouteError } from "react-router";

import { Button } from "@/components/ui/button";
import { APP_PATHS } from "@/lib/appPaths";

/**
 * Error boundary for gated pages: explains a `requirePermission` 403 inside the shell, keeping the
 * URL, and passes every other error up to the next boundary.
 */
export function NoAccessBoundary() {
  const error = useRouteError();
  if (!isRouteErrorResponse(error) || error.status !== 403) throw error;

  return (
    <div className="flex flex-1 flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">You don't have access to this page</h1>
      <p className="text-sm text-muted-foreground">
        It's only available to admins. Ask an admin if you think you need it.
      </p>
      <Button asChild variant="outline">
        <Link to={APP_PATHS.dashboard}>Go to the dashboard</Link>
      </Button>
    </div>
  );
}
