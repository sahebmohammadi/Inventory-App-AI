import type { LedgerParams } from "../api";

export const movementsQueryKey = ["movements"] as const;

export const ledgerQueryKey = (params: LedgerParams) => [...movementsQueryKey, "list", params] as const;

export const movementAuthorsQueryKey = [...movementsQueryKey, "authors"] as const;
