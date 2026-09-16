import { useSearchParams } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { ResetLinkProblem } from "../components/ResetLinkProblem";
import { ResetPasswordForm } from "../components/ResetPasswordForm";
import { usePasswordResetCheck } from "../hooks";

/** Checks the link first, so nobody types a new password into a dead link. */
function ResetPasswordContent({ token }: { token: string }) {
  const checkQuery = usePasswordResetCheck(token);

  if (checkQuery.isPending) {
    return <p className="text-sm text-muted-foreground">Checking your link…</p>;
  }
  if (checkQuery.isError) {
    return <ResetLinkProblem error={checkQuery.error} />;
  }
  return <ResetPasswordForm token={token} />;
}

/** `/reset-password?token=` — opened from the emailed link, usually with no session. */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Choose a new password</CardTitle>
        </CardHeader>
        <CardContent>
          {token ? <ResetPasswordContent token={token} /> : <ResetLinkProblem error={undefined} />}
        </CardContent>
      </Card>
    </div>
  );
}
