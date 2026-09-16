import { useSearchParams } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { VerifyEmailPending } from "../components/VerifyEmailPending";
import { VerifyEmailToken } from "../components/VerifyEmailToken";

/** Router state register hands over, so the dev link survives the navigation. */
export interface VerifyEmailLocationState {
  devMailUrl?: string;
}

/**
 * `/verify-email`: without a token, tells a signed-in unverified person where the link went;
 * with `?token=`, verifies the emailed link — which may be opened on a device with no session.
 */
export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Verify your email</CardTitle>
        </CardHeader>
        <CardContent>
          {token ? <VerifyEmailToken token={token} /> : <VerifyEmailPending />}
        </CardContent>
      </Card>
    </div>
  );
}
