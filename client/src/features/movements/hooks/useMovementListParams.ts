import { movementSchemas } from "@inventory/shared";
import type { MovementType } from "@inventory/shared";

import { enumParam, useUrlListState } from "@/lib/useUrlListState";

import type { LedgerParams } from "../api";
import { endOfLocalDay, isBackwards, parseDay, startOfLocalDay } from "../lib/dateRange";

export const LEDGER_PAGE_SIZE = 25;

const FILTER_KEYS = ["product", "type", "user", "from", "to"] as const;

/**
 * Page and filters for `/movements`, kept in the URL. Days live in the URL as `YYYY-MM-DD` and
 * become the person's local day bounds only when the request is made.
 */
export function useMovementListParams() {
  const { searchParams, page, refilter, setPage, clear } = useUrlListState();

  const product = searchParams.get("product") ?? "";
  const user = searchParams.get("user") ?? "";
  const type = enumParam<MovementType>(searchParams.get("type"), movementSchemas.movementTypeSchema);
  const from = parseDay(searchParams.get("from"));
  const to = parseDay(searchParams.get("to"));
  const rangeError = isBackwards(from, to);

  const query: LedgerParams = {
    page,
    limit: LEDGER_PAGE_SIZE,
    ...(product ? { product } : {}),
    ...(type ? { type } : {}),
    ...(user ? { user } : {}),
    ...(from ? { from: startOfLocalDay(from) } : {}),
    ...(to ? { to: endOfLocalDay(to) } : {}),
  };

  return {
    page,
    product,
    type,
    user,
    from,
    to,
    /** A backwards range sends no request; the page shows why. */
    rangeError,
    isFiltered: Boolean(product || type || user || from || to),
    query,
    setPage,
    setProduct: (next: string) => refilter({ product: next }),
    setType: (next: MovementType | "") => refilter({ type: next }),
    setUser: (next: string) => refilter({ user: next }),
    setFrom: (next: string) => refilter({ from: next }),
    setTo: (next: string) => refilter({ to: next }),
    clearFilters: () => clear(FILTER_KEYS),
  };
}
