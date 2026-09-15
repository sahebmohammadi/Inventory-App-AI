import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { QRCodeSVG } from "qrcode.react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

import {
  useStartTelegramSession,
  useTelegramSessionStatus,
  useVerifyTelegramCode,
} from "../hooks";
import { TelegramCheckInboxPanel } from "./TelegramCheckInboxPanel";
import { TelegramProfileForm } from "./TelegramProfileForm";

function isExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() <= Date.now();
}

function useCountdown(expiresAt: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) return 0;
  return Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000));
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Telegram tab of the login page (auth PRD §4, §11) — start → poll → code entry → signed in. */
export function TelegramSignIn() {
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState<string>();
  const [deepLink, setDeepLink] = useState<string>();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState<{ devMailUrl?: string }>();

  const startMutation = useStartTelegramSession();
  const statusQuery = useTelegramSessionStatus(sessionId);
  const verifyMutation = useVerifyTelegramCode();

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
    setCode("");
    setCodeError(undefined);
    setAwaitingEmailConfirm(undefined);
    requestSession();
  }

  function submitCode(value: string) {
    if (!sessionId) return;
    setCodeError(undefined);
    verifyMutation.mutate(
      { sessionId, code: value },
      {
        onSuccess: (response) => {
          if (response.status === "CONSUMED") {
            navigate("/home", { replace: true });
          }
          // AWAITING_PROFILE: the hook already updated the polled status, which drives the
          // profile-form render below.
        },
        onError: (error) => {
          const errCode = isAxiosError(error) ? error.response?.data?.error?.code : undefined;
          if (errCode === "OTP_EXPIRED" || errCode === "SESSION_EXPIRED") {
            toast.error("This code expired. Start over.");
          } else {
            setCodeError("Incorrect code. Please try again.");
          }
          setCode("");
        },
      },
    );
  }

  const status = statusQuery.data?.status;
  const countdown = useCountdown(statusQuery.data?.expiresAt);
  const expired = statusQuery.isError || Boolean(statusQuery.data && isExpired(statusQuery.data.expiresAt));

  if (startMutation.isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-sm text-muted-foreground">Could not start Telegram sign-in.</p>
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
        onSignedIn={() => navigate("/home", { replace: true })}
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
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code sent to you on Telegram.
        </p>
        <InputOTP
          maxLength={6}
          value={code}
          onChange={setCode}
          onComplete={submitCode}
          disabled={verifyMutation.isPending}
          aria-label="Telegram sign-in code"
          aria-invalid={codeError ? true : undefined}
        >
          <InputOTPGroup>
            {Array.from({ length: 6 }, (_, i) => (
              <InputOTPSlot key={i} index={i} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {codeError && <p className="text-sm text-destructive">{codeError}</p>}
        <p className="text-xs text-muted-foreground">Expires in {formatCountdown(countdown)}</p>
        <Button variant="ghost" size="sm" onClick={startOver}>
          Start over
        </Button>
      </div>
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
