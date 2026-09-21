import type { MovementType } from "@inventory/shared";

import { Badge } from "@/components/ui/badge";
import { MOVEMENT_TYPE_LABEL, MOVEMENT_TYPE_VARIANT } from "@/lib/movementType";

export function MovementTypeBadge({ type }: { type: MovementType }) {
  return <Badge variant={MOVEMENT_TYPE_VARIANT[type]}>{MOVEMENT_TYPE_LABEL[type]}</Badge>;
}
