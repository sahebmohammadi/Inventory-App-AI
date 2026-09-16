import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { SignOutButton } from "../components/SignOutButton";
import { useGateScreen } from "../lib/useGateScreen";

/** `/rejected`: the decision is final from here, so it shows the reason and sign out — no polling. */
export function RejectedPage() {
  const { isPending, user } = useGateScreen("/rejected");

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Account not approved</CardTitle>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            user && (
              <div className="flex flex-col gap-4 text-center">
                <p className="text-sm text-muted-foreground">
                  An admin rejected your account, so you can't use the app.
                </p>
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">Reason</p>
                  <p className="text-sm">{user.statusReason ?? "No reason was given."}</p>
                </div>
                <SignOutButton />
              </div>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}
