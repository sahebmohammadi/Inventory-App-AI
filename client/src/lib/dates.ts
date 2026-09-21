const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** A day in the viewer's locale: "Jan 12, 2026". */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** A moment in the viewer's locale and time zone: "Jan 12, 2026, 3:04 PM". */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}
