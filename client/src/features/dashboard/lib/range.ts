import { dashboardSchemas } from "@inventory/shared";
import type { DashboardInterval } from "@inventory/shared";

export const RANGE_PRESETS = ["today", "7d", "30d", "month", "all", "custom"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export type FixedPreset = Exclude<RangePreset, "custom">;

export const DEFAULT_PRESET: FixedPreset = "30d";

export const PRESET_LABEL: Record<RangePreset, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  month: "This month",
  all: "All time",
  custom: "Custom",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The person's own calendar day as `YYYY-MM-DD`. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date);
}

export function addDays(day: string, days: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + days);
  return localDay(date);
}

/** Days in `from..to`, both counted. Rounding absorbs a DST hour. */
export function inclusiveDays(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;
}

/**
 * Every preset runs to the end of today: nothing can be recorded later than now. All time has no
 * start; the server begins at the first movement.
 */
export function presetDays(preset: FixedPreset, today: string): { from: string | undefined; to: string } {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "all":
      return { from: undefined, to: today };
  }
}

/** Why a custom range can't be shown, or undefined when it can. Days compare as strings. */
export function customRangeError(
  from: string | undefined,
  to: string | undefined,
  today: string,
): string | undefined {
  if (!from || !to) return "Pick a start and an end day.";
  if (from > to) return "The range ends before it starts.";
  if (to > today) return "The range can't end after today.";
  if (inclusiveDays(from, to) > dashboardSchemas.DASHBOARD_MAX_RANGE_DAYS) {
    return `The range can be at most ${dashboardSchemas.DASHBOARD_MAX_RANGE_DAYS} days.`;
  }
  return undefined;
}

const dayLabel = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * A bucket by its first day, "Mar 2", or by month, "Mar 2026". The day is already the person's
 * own, so it's read as UTC.
 */
export function formatBucket(day: string, interval: DashboardInterval): string {
  return (interval === "month" ? monthLabel : dayLabel).format(new Date(`${day}T00:00:00Z`));
}
