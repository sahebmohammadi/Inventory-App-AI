import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorCodeOf } from "@/lib/api";
import { TelegramOtpForm } from "@/features/auth/components/TelegramOtpForm";
import { useTelegramSessionStatus } from "@/features/auth/hooks";
import { formatCountdown, isExpired, useCountdown } from "@/features/auth/lib/countdown";
import { rateLimitMessage } from "@/features/auth/lib/rateLimit";

import { useStartTelegramLink } from "../hooks";

/**
 * Linking Telegram from `/profile` (auth PRD §4 "Linking from profile"): the sign-in handshake,
 * started for the signed-in Account by the "Link Telegram" button. A correct code links
 * immediately; there is no profile step and no confirmation email.
 */
export function TelegramLinkPanel() {
  const [link, setLink] = useState<{ sessionId: string; deepLink: string }>();
  const startLink = useStartTelegramLink();
  const statusQuery = useTelegramSessionStatus(link?.sessionId);
  const countdown = useCountdown(statusQuery.data?.expiresAt);

  function requestLink() {
    startLink.mutate(undefined, {
      onSuccess: ({ sessionId, deepLink }) => setLink({ sessionId, deepLink }),
    });
  }

  function cancel() {
    startLink.reset();
    setLink(undefined);
  }

  if (startLink.isError) {
    const message =
      errorCodeOf(startLink.error) === "TELEGRAM_ALREADY_LINKED"
        ? "Your account already has a Linked Telegram."
        : (rateLimitMessage(startLink.error) ?? "Could not start linking Telegram.");
    return (
      <div className="flex flex-col gap-2">
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={requestLink}>
            Try again
          </Button>
          <Button variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  if (!link && !startLink.isPending) {
    return (
      <div>
        <Button size="sm" onClick={requestLink}>
          Link Telegram
        </Button>
      </div>
    );
  }

  if (!link || (statusQuery.isPending && !statusQuery.data)) {
    return <Skeleton className="h-40 w-full" aria-label="Starting Telegram link" />;
  }

  const expired = statusQuery.isError || Boolean(statusQuery.data && isExpired(statusQuery.data.expiresAt));
  if (expired) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">This link attempt has expired.</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={requestLink}>
            Start over
          </Button>
          <Button variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  if (statusQuery.data?.status === "AWAITING_OTP") {
    return (
      <TelegramOtpForm
        sessionId={link.sessionId}
        expiresAt={statusQuery.data.expiresAt}
        resendsLeft={statusQuery.data.resendsLeft}
        resendAvailableAt={statusQuery.data.resendAvailableAt}
        onConsumed={() => {
          toast.success("Telegram linked. You can now sign in with it.");
        }}
        onRefetchStatus={() => void statusQuery.refetch()}
        onStartOver={requestLink}
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="rounded-lg border p-3">
        <QRCodeSVG value={link.deepLink} size={160} />
      </div>
      <a href={link.deepLink} target="_blank" rel="noreferrer">
        <Button type="button">Open Telegram</Button>
      </a>
      <p className="text-sm text-muted-foreground">
        Scan the QR code or open the link on your phone, then press Start in the bot.
      </p>
      <p className="text-xs text-muted-foreground">Expires in {formatCountdown(countdown)}</p>
      <Button variant="ghost" size="sm" onClick={cancel}>
        Cancel
      </Button>
    </div>
  );
}
