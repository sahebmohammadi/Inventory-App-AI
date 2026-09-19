import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/auth/hooks";

import { CredentialPanel } from "../components/CredentialPanel";
import { DeviceSessionsCard } from "../components/DeviceSessionsCard";
import { DisplayNameForm } from "../components/DisplayNameForm";

/** `/app/profile` (PRD §7.7): who you are, how you sign in, and where you're signed in. */
export function ProfilePage() {
  const meQuery = useMe();

  let body: React.ReactNode;
  if (meQuery.isPending) {
    body = (
      <div className="flex flex-col gap-4" aria-label="Loading profile">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  } else if (meQuery.isError) {
    body = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">Could not load your profile.</p>
        <Button variant="outline" size="sm" onClick={() => void meQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  } else {
    const user = meQuery.data;
    body = (
      <>
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <DisplayNameForm key={user.displayName} displayName={user.displayName} />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">Email</p>
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {user.email}
                <Badge variant={user.emailVerified ? "secondary" : "destructive"}>
                  {user.emailVerified ? "Verified" : "Unverified"}
                </Badge>
              </p>
            </div>
          </CardContent>
        </Card>
        <CredentialPanel user={user} />
        <DeviceSessionsCard />
      </>
    );
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-semibold">Profile</h1>
      {body}
    </div>
  );
}
