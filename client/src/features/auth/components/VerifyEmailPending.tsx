import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { useLogout, useMe, useResendEmailVerification } from "../hooks";
import { formatCountdown, useCountdown } from "../lib/countdown";
import { landingRouteFor } from "../lib/landingRoute";
import { retryAfterSeconds } from "../lib/rateLimit";
import type { VerifyEmailLocationState } from "../pages/VerifyEmailPage";
import { ChangeEmailForm } from "./ChangeEmailForm";

/** No-token mode of `/verify-email`: where the link went, resend, change email, sign out. */
export function VerifyEmailPending() {
  const navigate = useNavigate();
  const location = useLocation();
  const [devMailUrl, setDevMailUrl] = useState(
    (location.state as VerifyEmailLocationState | null)?.devMailUrl,
  );
  const [notice, setNotice] = useState<string>();
  const [resendAvailableAt, setResendAvailableAt] = useState<string>();
  const [changingEmail, setChangingEmail] = useState(false);
  const resendCooldown = useCountdown(resendAvailableAt);
  const meQuery = useMe();
  const resendMutation = useResendEmailVerification();
  const logoutMutation = useLogout();

  useEffect(() => {
    if (meQuery.isError) {
      navigate("/login", { replace: true });
    } else if (meQuery.data?.emailVerified) {
      navigate(landingRouteFor(meQuery.data), { replace: true });
    }
  }, [meQuery.isError, meQuery.data, navigate]);

  if (meQuery.isPending) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (meQuery.isError || meQuery.data.emailVerified) {
    return null;
  }

  const startCooldown = (retryAfter: number) =>
    setResendAvailableAt(new Date(Date.now() + retryAfter * 1000).toISOString());

  const resend = () =>
    resendMutation.mutate(undefined, {
      onSuccess: (response) => {
        setDevMailUrl(response.devMailUrl);
        setNotice("A new verification link is on its way.");
      },
      onError: (error) => {
        const retryAfter = retryAfterSeconds(error);
        if (retryAfter) {
          startCooldown(retryAfter);
          return;
        }
        toast.error("Could not resend the email. Please try again.");
      },
    });

  return (
    <div className="flex flex-col gap-4 text-center">
      <p className="text-sm text-muted-foreground">
        We sent a verification link to{" "}
        <span className="font-medium text-foreground">{meQuery.data.email}</span>. Open it to
        continue.
      </p>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {devMailUrl && (
        <a href={devMailUrl} className="text-sm underline">
          Open verification link (dev only)
        </a>
      )}
      <Button
        disabled={resendCooldown > 0}
        loading={resendMutation.isPending}
        onClick={resend}
      >
        {resendCooldown > 0
          ? `Resend email (${formatCountdown(resendCooldown)})`
          : "Resend email"}
      </Button>
      {changingEmail ? (
        <ChangeEmailForm
          currentEmail={meQuery.data.email}
          onChanged={(newDevMailUrl) => {
            setDevMailUrl(newDevMailUrl);
            setNotice("Email updated. We sent a new verification link.");
            setChangingEmail(false);
          }}
          onRateLimited={startCooldown}
          onCancel={() => setChangingEmail(false)}
        />
      ) : (
        <Button variant="link" onClick={() => setChangingEmail(true)}>
          Change my email
        </Button>
      )}
      <Button
        variant="outline"
        loading={logoutMutation.isPending}
        onClick={() =>
          logoutMutation.mutate(undefined, {
            onSuccess: () => navigate("/login", { replace: true }),
          })
        }
      >
        Sign out
      </Button>
    </div>
  );
}
