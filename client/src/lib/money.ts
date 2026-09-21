/**
 * The one place money is turned into text (root CLAUDE.md): two decimals, always. The currency
 * is fixed to USD until Settings (Task 5a) supplies it.
 */
const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatMoney(amount: number): string {
  return formatter.format(amount);
}
