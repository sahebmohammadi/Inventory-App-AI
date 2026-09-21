import type { ProductListItem } from "@inventory/shared";

export type StockLevel = "out" | "low" | "in";

/** PRD §7.9: out is `quantity === 0`, low is `0 < quantity ≤ lowStockThreshold` (from Settings). */
export function stockLevel(product: Pick<ProductListItem, "quantity">, lowStockThreshold: number): StockLevel {
  if (product.quantity === 0) return "out";
  return product.quantity <= lowStockThreshold ? "low" : "in";
}

export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = {
  out: "Out of stock",
  low: "Low stock",
  in: "In stock",
};
