import type { MovementType } from "@inventory/shared";

export const MOVEMENT_TYPES: readonly MovementType[] = ["RECEIVE", "SHIP", "ADJUSTMENT"];

export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  RECEIVE: "Receive",
  SHIP: "Ship",
  ADJUSTMENT: "Adjustment",
};

/** "+5" for stock in, "-3" for stock out. */
export function signedDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}
