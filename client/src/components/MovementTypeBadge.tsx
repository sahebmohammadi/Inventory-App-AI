import type { MovementType } from "@inventory/shared";
import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ToneBadge, type BadgeTone } from "@/components/ToneBadge";
import { MOVEMENT_TYPE_LABEL } from "@/lib/movementType";

const MOVEMENT_TYPE_BADGE: Record<MovementType, { tone: BadgeTone; icon: LucideIcon }> = {
  RECEIVE: { tone: "success", icon: ArrowDownToLine },
  SHIP: { tone: "info", icon: ArrowUpFromLine },
  ADJUSTMENT: { tone: "neutral", icon: SlidersHorizontal },
};

export function MovementTypeBadge({ type }: { type: MovementType }) {
  const { tone, icon } = MOVEMENT_TYPE_BADGE[type];
  return (
    <ToneBadge tone={tone} icon={icon}>
      {MOVEMENT_TYPE_LABEL[type]}
    </ToneBadge>
  );
}
