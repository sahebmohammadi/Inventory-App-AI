import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";

export type BadgeTone = "success" | "warning" | "danger" | "info" | "accent" | "neutral";

const TONE_CLASS: Record<BadgeTone, { badge: string; dot: string }> = {
  success: {
    badge: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  warning: {
    badge: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  danger: {
    badge: "bg-destructive/10 text-destructive dark:bg-destructive/20",
    dot: "bg-destructive",
  },
  info: {
    badge: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  accent: {
    badge: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400",
    dot: "bg-violet-500",
  },
  neutral: {
    badge: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

/**
 * A tinted badge for enum values. The label carries the meaning; tone and icon only reinforce it
 * (client/CLAUDE.md accessibility). Without an icon, a coloured dot leads the label.
 */
export function ToneBadge({
  tone,
  icon: Icon,
  className,
  children,
}: {
  tone: BadgeTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  const { badge, dot } = TONE_CLASS[tone];
  return (
    <Badge variant="outline" className={cn("border-transparent", badge, className)}>
      {Icon ? (
        <Icon aria-hidden="true" />
      ) : (
        <span className={cn("size-1.5 rounded-full", dot)} aria-hidden="true" />
      )}
      {children}
    </Badge>
  );
}
