import type { ProductListItem } from "@inventory/shared";

import { ToneBadge, type BadgeTone } from "@/components/ToneBadge";

import { STOCK_LEVEL_LABEL, stockLevel, type StockLevel } from "../lib/stockBadge";

const LEVEL_TONE: Record<StockLevel, BadgeTone> = {
  in: "success",
  low: "warning",
  out: "danger",
};

export function StockBadge({ product }: { product: Pick<ProductListItem, "quantity"> }) {
  const level = stockLevel(product);
  return <ToneBadge tone={LEVEL_TONE[level]}>{STOCK_LEVEL_LABEL[level]}</ToneBadge>;
}
