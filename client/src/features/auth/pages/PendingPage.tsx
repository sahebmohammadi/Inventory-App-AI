import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { SignOutButton } from "../components/SignOutButton";
import { useGateScreen } from "../lib/useGateScreen";

export const PENDING_POLL_INTERVAL_MS = 15_000;

/** `/pending`: waits for an admin's approval, checking "me" until the Account state changes. */
export function PendingPage() {
  const { isPending, user } = useGateScreen("/pending", {
    refetchInterval: PENDING_POLL_INTERVAL_MS,
  });

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Waiting for approval</CardTitle>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            user && (
              <div className="flex flex-col gap-4 text-center">
                <p className="text-sm text-muted-foreground">
                  Your account <span className="font-medium text-foreground">{user.email}</span>{" "}
                  is verified. An admin needs to approve it before you can use the app.
                </p>
                <p className="text-sm text-muted-foreground">
                  This page checks every 15 seconds and moves on as soon as you're approved.
                </p>
                <SignOutButton />
              </div>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}
