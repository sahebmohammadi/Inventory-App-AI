import type { ProductListItem } from "@inventory/shared";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";

import { STOCK_LEVEL_LABEL, stockLevel, type StockLevel } from "../lib/stockBadge";

const LEVEL_CLASS: Record<StockLevel, { badge: string; dot: string }> = {
  in: {
    badge: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  low: {
    badge: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  out: {
    badge: "bg-destructive/10 text-destructive dark:bg-destructive/20",
    dot: "bg-destructive",
  },
};

/** In / low / out of stock; the label carries the meaning, the colour only reinforces it. */
export function StockBadge({ product }: { product: Pick<ProductListItem, "quantity"> }) {
  const level = stockLevel(product);
  const { badge, dot } = LEVEL_CLASS[level];
  return (
    <Badge variant="outline" className={cn("border-transparent", badge)}>
      <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />
      {STOCK_LEVEL_LABEL[level]}
    </Badge>
  );
}
