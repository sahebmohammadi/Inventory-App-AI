import type { ProductListItem } from "@inventory/shared";

/** Until Settings lands (Task 5a) this matches the server's stopgap threshold. */
export const LOW_STOCK_THRESHOLD = 10;

export type StockLevel = "out" | "low" | "in";

export function stockLevel(product: Pick<ProductListItem, "quantity">): StockLevel {
  if (product.quantity === 0) return "out";
  return product.quantity <= LOW_STOCK_THRESHOLD ? "low" : "in";
}

export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = {
  out: "Out of stock",
  low: "Low stock",
  in: "In stock",
};
