import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useNavigate, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";

import { useStartTelegramSession, useTelegramSessionStatus } from "../hooks";
import { postSignInRoute } from "../lib/landingRoute";
import { formatCountdown, isExpired, useCountdown } from "../lib/countdown";
import { rateLimitMessage } from "../lib/rateLimit";
import { TelegramCheckInboxPanel } from "./TelegramCheckInboxPanel";
import { TelegramOtpForm } from "./TelegramOtpForm";
import { TelegramProfileForm } from "./TelegramProfileForm";

/** Telegram tab of the login page (auth PRD §4, §11) — start → poll → code entry → signed in. */
export function TelegramSignIn() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [sessionId, setSessionId] = useState<string>();
  const [deepLink, setDeepLink] = useState<string>();
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState<{ devMailUrl?: string }>();

  const startMutation = useStartTelegramSession();
  const statusQuery = useTelegramSessionStatus(sessionId);

  function requestSession() {
    startMutation.mutate(undefined, {
      onSuccess: (session) => {
        setSessionId(session.sessionId);
        setDeepLink(session.deepLink);
      },
    });
  }

  // Starts a session as soon as the Telegram tab is shown.
  useEffect(() => {
    requestSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startOver() {
    setAwaitingEmailConfirm(undefined);
    requestSession();
  }

  const status = statusQuery.data?.status;
  const countdown = useCountdown(statusQuery.data?.expiresAt);
  const expired = statusQuery.isError || Boolean(statusQuery.data && isExpired(statusQuery.data.expiresAt));

  const startRateLimited = rateLimitMessage(startMutation.error);

  if (startMutation.isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        {startRateLimited ? (
          <p role="alert" className="text-sm text-destructive">
            {startRateLimited}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Could not start Telegram sign-in.</p>
        )}
        <Button variant="outline" onClick={startOver}>
          Try again
        </Button>
      </div>
    );
  }

  if (!sessionId || (statusQuery.isPending && !statusQuery.data)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>;
  }

  if (awaitingEmailConfirm) {
    return (
      <TelegramCheckInboxPanel devMailUrl={awaitingEmailConfirm.devMailUrl} onStartOver={startOver} />
    );
  }

  if (status === "AWAITING_PROFILE") {
    // The verify response doesn't carry the server's freshly-extended (10-minute) expiry, so
    // this step ignores the stale AWAITING_OTP `expired` flag rather than misjudge it.
    return (
      <TelegramProfileForm
        sessionId={sessionId}
        prefillDisplayName={statusQuery.data?.prefill?.displayName ?? ""}
        onSignedIn={(user) => navigate(postSignInRoute(user, searchParams), { replace: true })}
        onAwaitingEmailConfirm={(devMailUrl) => setAwaitingEmailConfirm({ devMailUrl })}
        onStartOver={startOver}
      />
    );
  }

  if (expired) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-sm text-muted-foreground">This sign-in attempt has expired.</p>
        <Button variant="outline" onClick={startOver}>
          Start over
        </Button>
      </div>
    );
  }

  if (status === "AWAITING_OTP") {
    return (
      <TelegramOtpForm
        sessionId={sessionId}
        expiresAt={statusQuery.data!.expiresAt}
        resendsLeft={statusQuery.data?.resendsLeft ?? 0}
        resendAvailableAt={statusQuery.data?.resendAvailableAt ?? null}
        onConsumed={(user) => navigate(postSignInRoute(user, searchParams), { replace: true })}
        onRefetchStatus={() => void statusQuery.refetch()}
        onStartOver={startOver}
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      <div className="rounded-lg border p-3">{deepLink && <QRCodeSVG value={deepLink} size={180} />}</div>
      <a href={deepLink} target="_blank" rel="noreferrer">
        <Button type="button">Open Telegram</Button>
      </a>
      <p className="text-sm text-muted-foreground">
        Scan the QR code or open the link on your phone, then press Start in the bot.
      </p>
      <p className="text-xs text-muted-foreground">Expires in {formatCountdown(countdown)}</p>
      <Button variant="ghost" size="sm" onClick={startOver}>
        Start over
      </Button>
    </div>
  );
}
