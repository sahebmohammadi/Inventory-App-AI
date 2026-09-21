const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A `YYYY-MM-DD` that names a real calendar day, or undefined. */
export function parseDay(value: string | null | undefined): string | undefined {
  const match = value ? DAY.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  const real = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return real ? value ?? undefined : undefined;
}

function localDate(day: string, hours: number, minutes: number, seconds: number, ms: number): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date, hours, minutes, seconds, ms);
}

/** The first instant of the person's own day, as an ISO string the server can compare against. */
export function startOfLocalDay(day: string): string {
  return localDate(day, 0, 0, 0, 0).toISOString();
}

/** The last instant of the person's own day. */
export function endOfLocalDay(day: string): string {
  return localDate(day, 23, 59, 59, 999).toISOString();
}

/** Days are `YYYY-MM-DD`, so plain string order is calendar order. */
export function isBackwards(from: string | undefined, to: string | undefined): boolean {
  return Boolean(from && to && from > to);
}
