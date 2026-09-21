import { keepPreviousData, useQuery } from "@tanstack/react-query";

import * as movementsApi from "../api";
import type { LedgerParams } from "../api";
import { ledgerQueryKey, movementAuthorsQueryKey } from "./queryKeys";

export function useMovements(params: LedgerParams, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ledgerQueryKey(params),
    queryFn: () => movementsApi.listMovements(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMovementAuthors() {
  return useQuery({ queryKey: movementAuthorsQueryKey, queryFn: movementsApi.listMovementAuthors });
}
