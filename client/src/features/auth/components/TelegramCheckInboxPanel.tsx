import { Button } from "@/components/ui/button";

interface TelegramCheckInboxPanelProps {
  devMailUrl?: string;
  onStartOver: () => void;
}

/**
 * `AWAITING_EMAIL_CONFIRM` (auth PRD §4 step 5, case ii): nothing is signed in here, and this
 * tab never auto-advances — the person must open the Link confirmation email themselves.
 */
export function TelegramCheckInboxPanel({ devMailUrl, onStartOver }: TelegramCheckInboxPanelProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="text-sm font-medium">Check your inbox</p>
      <p className="text-sm text-muted-foreground">
        We found an existing account with that email. We sent a confirmation link there — open
        it from that inbox to attach Telegram to your account.
      </p>
      {devMailUrl && (
        <a href={devMailUrl} className="text-sm underline" target="_blank" rel="noreferrer">
          Open confirmation link (dev only)
        </a>
      )}
      <Button variant="ghost" size="sm" onClick={onStartOver}>
        Start over
      </Button>
    </div>
  );
}
