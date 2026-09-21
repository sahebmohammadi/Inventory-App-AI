import { useNavigate } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { useDeviceSessions, useSignOutEverywhere } from "../hooks";
import { relativeTime } from "../lib/relativeTime";
import { userAgentLabel } from "../lib/userAgentLabel";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/** Active Device sessions, and Sign out everywhere (this browser included). */
export function DeviceSessionsCard() {
  const navigate = useNavigate();
  const sessionsQuery = useDeviceSessions();
  const signOutEverywhere = useSignOutEverywhere();

  function confirmSignOutEverywhere() {
    signOutEverywhere.mutate(undefined, {
      onSuccess: () => navigate("/login", { replace: true }),
      onError: () => toast.error("Could not sign out everywhere. Please try again."),
    });
  }

  let content: React.ReactNode;
  if (sessionsQuery.isPending) {
    content = (
      <div className="flex flex-col gap-3" aria-label="Loading sessions">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  } else if (sessionsQuery.isError) {
    content = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">Could not load your sessions.</p>
        <Button variant="outline" size="sm" onClick={() => void sessionsQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  } else if (sessionsQuery.data.sessions.length === 0) {
    content = <p className="text-sm text-muted-foreground">No active sessions.</p>;
  } else {
    content = (
      <ul className="flex flex-col divide-y">
        {sessionsQuery.data.sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="flex flex-col gap-0.5">
              <p className="flex items-center gap-2 font-medium">
                {userAgentLabel(session.userAgent)}
                {session.current && <Badge>This device</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                {session.ip ? `${session.ip} · ` : ""}Active {relativeTime(session.lastActiveAt)} · Signed
                in {relativeTime(session.signedInAt)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active sessions</CardTitle>
        <CardDescription>Every browser or device signed in to this account.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {content}
        <div>
          <ConfirmDialog
            trigger={
              <Button variant="destructive" disabled={signOutEverywhere.isPending}>
                Sign out everywhere
              </Button>
            }
            title="Sign out everywhere?"
            description="Every session ends, including this one. You'll need to sign in again on each device."
            confirmLabel="Sign out everywhere"
            onConfirm={confirmSignOutEverywhere}
          />
        </div>
      </CardContent>
    </Card>
  );
}
