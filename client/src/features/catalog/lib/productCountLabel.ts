/** "No products" · "1 product" · "12 products" — archived products included. */
export function productCountLabel(count: number): string {
  if (count === 0) return "No products";
  return count === 1 ? "1 product" : `${count} products`;
}
