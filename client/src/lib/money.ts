const formatters = new Map<string, Intl.NumberFormat>();

/**
 * The one place money is turned into text (root CLAUDE.md): two decimals, always, in the
 * currency from Settings. Formatters are cached per currency.
 */
export function formatMoney(amount: number, currency: string): string {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(currency, formatter);
  }
  return formatter.format(amount);
}
