import type { User } from "@inventory/shared";
import { Send, ShieldCheck, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";

/** Only the unverified case gets a badge — a verified address is the unremarkable one. */
export function VerifiedBadge({ emailVerified }: { emailVerified: boolean }) {
  if (emailVerified) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <ShieldCheck className="size-3" aria-hidden="true" />
        Verified
      </span>
    );
  }
  return (
    <Badge variant="destructive">
      <ShieldAlert aria-hidden="true" />
      Unverified
    </Badge>
  );
}

export function TelegramHandle({ user }: { user: User }) {
  if (user.telegramId == null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <Send className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
      {user.telegramUsername ? `@${user.telegramUsername}` : "Linked"}
    </span>
  );
}
