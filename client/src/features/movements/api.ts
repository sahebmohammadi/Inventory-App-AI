import { ROUTES } from "@inventory/shared";
import type { LedgerMeta, MovementAuthor, MovementEntity, MovementType } from "@inventory/shared";

import { api } from "@/lib/api";

export interface LedgerParams {
  page: number;
  limit: number;
  product?: string;
  type?: MovementType;
  user?: string;
  /** ISO instants; the page turns the picked days into local day bounds. */
  from?: string;
  to?: string;
}

export interface LedgerPage {
  items: MovementEntity[];
  meta: LedgerMeta;
}

export async function listMovements(params: LedgerParams): Promise<LedgerPage> {
  const res = await api.get<{ data: MovementEntity[]; meta: LedgerMeta }>(ROUTES.movements.list, { params });
  return { items: res.data.data, meta: res.data.meta };
}

export async function listMovementAuthors(): Promise<MovementAuthor[]> {
  const res = await api.get<{ data: MovementAuthor[] }>(ROUTES.movements.authors);
  return res.data.data;
}
