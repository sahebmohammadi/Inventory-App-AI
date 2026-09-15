import { useEffect } from "react";
import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { useLogout, useMe } from "../hooks";

/**
 * Temporary placeholder (decision 7 from the Task 1a interview) — /verify-email, /pending,
 * and /rejected don't exist until Task 1c. This just proves the session round-trips.
 */
export function HomePage() {
  const navigate = useNavigate();
  const meQuery = useMe();
  const logoutMutation = useLogout();

  useEffect(() => {
    if (meQuery.isError) {
      navigate("/login", { replace: true });
    }
  }, [meQuery.isError, navigate]);

  if (meQuery.isPending) {
    return <p className="p-4 text-muted-foreground">Loading…</p>;
  }

  if (meQuery.isError || !meQuery.data) {
    return null;
  }

  const user = meQuery.data;

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Signed in</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p>
            Signed in as <span className="font-medium">{user.email}</span>, status:{" "}
            <span className="font-medium">{user.status}</span>
          </p>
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
        </CardContent>
      </Card>
    </div>
  );
}
