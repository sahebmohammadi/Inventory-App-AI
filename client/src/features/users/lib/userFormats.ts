const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "12 Jan 2026" — short enough for a table cell, unambiguous about the month. */
export function shortDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** A `null` `lastLoginAt` means the Account has never signed in, not that the date is missing. */
export function lastLoginLabel(iso: string | null): string {
  return iso ? shortDate(iso) : "Never";
}
