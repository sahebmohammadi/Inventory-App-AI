import type { MovementType } from "@inventory/shared";

export const MOVEMENT_TYPES: readonly MovementType[] = ["RECEIVE", "SHIP", "ADJUSTMENT"];
export const TYPE_LABEL: Record<MovementType, string> = { RECEIVE: "Receive", SHIP: "Ship", ADJUSTMENT: "Adjustment" };
export const TYPE_VARIANT = { RECEIVE: "outline", SHIP: "secondary", ADJUSTMENT: "default" } as const;
