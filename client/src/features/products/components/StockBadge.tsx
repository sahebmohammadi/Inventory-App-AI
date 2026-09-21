import type { ProductListItem } from "@inventory/shared";

import { ToneBadge, type BadgeTone } from "@/components/ToneBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/features/settings/hooks";

import { STOCK_LEVEL_LABEL, stockLevel, type StockLevel } from "../lib/stockBadge";

const LEVEL_TONE: Record<StockLevel, BadgeTone> = {
  in: "success",
  low: "warning",
  out: "danger",
};

export function StockBadge({ product }: { product: Pick<ProductListItem, "quantity"> }) {
  const { data: settings, isError } = useSettings();
  if (!settings && isError) return <span title="Settings could not be loaded">—</span>;
  if (!settings) return <Skeleton className="h-5 w-16" aria-label="Loading stock status" />;
  const level = stockLevel(product, settings.lowStockThreshold);
  return <ToneBadge tone={LEVEL_TONE[level]}>{STOCK_LEVEL_LABEL[level]}</ToneBadge>;
}
