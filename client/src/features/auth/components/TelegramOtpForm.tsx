import { useState } from "react";
import type { User } from "@inventory/shared";
import { isAxiosError } from "axios";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

import { useResendTelegramCode, useVerifyTelegramCode } from "../hooks";
import { formatCountdown, useCountdown } from "../lib/countdown";
import { rateLimitMessage } from "../lib/rateLimit";

interface TelegramOtpFormProps {
  sessionId: string;
  expiresAt: string;
  resendsLeft: number;
  resendAvailableAt: string | null;
  onConsumed: (user: User) => void;
  /** Resyncs the polled status against the server — used when a mutation error means our local
   * view (attempts/resends/expiry) may already be stale. */
  onRefetchStatus: () => void;
  onStartOver: () => void;
}

/** The code-entry step of the Telegram tab (auth PRD §4, §11): attempts, expiry, and resend. */
export function TelegramOtpForm({
  sessionId,
  expiresAt,
  resendsLeft,
  resendAvailableAt,
  onConsumed,
  onRefetchStatus,
  onStartOver,
}: TelegramOtpFormProps) {
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();

  const verifyMutation = useVerifyTelegramCode();
  const resendMutation = useResendTelegramCode();

  const countdown = useCountdown(expiresAt);
  const resendCountdown = useCountdown(resendAvailableAt ?? undefined);

  function submitCode(value: string) {
    setCodeError(undefined);
    verifyMutation.mutate(
      { sessionId, code: value },
      {
        onSuccess: (response) => {
          if (response.status === "CONSUMED") {
            onConsumed(response.user);
          }
          // AWAITING_PROFILE: the hook already updated the polled status, which drives the
          // profile-form render one level up.
        },
        onError: (error) => {
          setCode("");
          const errBody = isAxiosError(error) ? error.response?.data?.error : undefined;

          const rateLimited = rateLimitMessage(error);
          if (rateLimited) {
            setCodeError(rateLimited);
            return;
          }

          if (errBody?.code === "SESSION_EXPIRED") {
            // Covers the Auth session being destroyed by a third wrong code as well as a plain
            // expiry — toast now instead of leaving a blank window, and refetch immediately
            // instead of waiting up to 2s for the next poll.
            toast.error("This sign-in attempt is no longer valid.");
            onRefetchStatus();
            return;
          }

          if (errBody?.code === "TELEGRAM_ALREADY_LINKED") {
            // Only a link attempt from /profile can get this: the Telegram account is taken.
            setCodeError("This Telegram account is already linked to another account.");
            return;
          }

          if (errBody?.code === "OTP_EXPIRED") {
            setCodeError(
              resendsLeft > 0
                ? "This code has expired. Request a new one below."
                : "This code has expired and no more codes are available. Start over.",
            );
            return;
          }

          if (errBody?.code === "OTP_INVALID") {
            const attemptsLeft = errBody.details?.attemptsLeft as number | undefined;
            if (attemptsLeft === 0) {
              toast.error("Too many incorrect codes.");
              onRefetchStatus();
              return;
            }
            setCodeError(
              attemptsLeft != null
                ? `Incorrect code. ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left.`
                : "Incorrect code. Please try again.",
            );
            return;
          }

          setCodeError("Incorrect code. Please try again.");
        },
      },
    );
  }

  function resendCode() {
    setCodeError(undefined);
    resendMutation.mutate(
      { sessionId },
      {
        onSuccess: () => {
          setCode("");
          toast.success("A new code was sent on Telegram.");
        },
        onError: (error) => {
          const errBody = isAxiosError(error) ? error.response?.data?.error : undefined;
          if (errBody?.code === "SESSION_EXPIRED") {
            onRefetchStatus();
            return;
          }
          if (errBody?.code === "RATE_LIMITED") {
            // Our client-side countdown can hit 0 a beat before the server's own check —
            // resync so the button reflects the true cooldown instead of looking stuck enabled.
            onRefetchStatus();
            toast.error("Please wait a moment before requesting another code.");
            return;
          }
          toast.error("Could not send a new code. Please wait and try again.");
        },
      },
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      <p className="text-sm text-muted-foreground">Enter the 6-digit code sent to you on Telegram.</p>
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
      {codeError && (
        <p role="alert" className="text-sm text-destructive">
          {codeError}
        </p>
      )}
      <p className="text-xs text-muted-foreground">Expires in {formatCountdown(countdown)}</p>
      {resendsLeft > 0 ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          disabled={resendCountdown > 0}
          loading={resendMutation.isPending}
          onClick={resendCode}
        >
          {resendCountdown > 0 ? `Resend code (${formatCountdown(resendCountdown)})` : "Resend code"}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">No more codes available for this attempt.</p>
      )}
      <Button variant="ghost" size="sm" onClick={onStartOver}>
        Start over
      </Button>
    </div>
  );
}
