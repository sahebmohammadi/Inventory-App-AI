import { movementSchemas } from "@inventory/shared";
import type { MovementType } from "@inventory/shared";
import { useCallback } from "react";
import { useSearchParams } from "react-router";

import type { LedgerParams } from "../api";
import { endOfLocalDay, isBackwards, parseDay, startOfLocalDay } from "../lib/dateRange";

export const LEDGER_PAGE_SIZE = 25;

/**
 * Page and filters for `/movements`, kept in the URL so a refresh or a shared link shows the
 * same ledger. Days live in the URL as `YYYY-MM-DD` and become the person's local day bounds
 * only when the request is made. Anything that changes what is listed goes back to page 1.
 */
export function useMovementListParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  const product = searchParams.get("product") ?? "";
  const user = searchParams.get("user") ?? "";
  const typeParam = searchParams.get("type");
  const type = movementSchemas.movementTypeSchema.safeParse(typeParam).success ? (typeParam as MovementType) : undefined;
  const from = parseDay(searchParams.get("from"));
  const to = parseDay(searchParams.get("to"));
  const rangeError = isBackwards(from, to);

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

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
    setPage: (next: number) => update({ page: next > 1 ? String(next) : undefined }),
    setProduct: (next: string) => update({ product: next || undefined, page: undefined }),
    setType: (next: MovementType | "") => update({ type: next || undefined, page: undefined }),
    setUser: (next: string) => update({ user: next || undefined, page: undefined }),
    setFrom: (next: string) => update({ from: next || undefined, page: undefined }),
    setTo: (next: string) => update({ to: next || undefined, page: undefined }),
    clearFilters: () =>
      update({ product: undefined, type: undefined, user: undefined, from: undefined, to: undefined, page: undefined }),
  };
}
