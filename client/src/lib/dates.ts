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

/** A `YYYY-MM-DD` day as local midnight — never `new Date(day)`, which reads it as UTC. */
export function dayToDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date);
}

/** The viewer's own calendar day of `date`, as `YYYY-MM-DD`. */
export function dateToDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A `YYYY-MM-DD` day in the viewer's locale: "Jan 12, 2026". */
export function formatDay(day: string): string {
  return dateFormat.format(dayToDate(day));
}
