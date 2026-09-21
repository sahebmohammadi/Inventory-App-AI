import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import { dashboardSchemas } from "@inventory/shared";
import type { DashboardBucket, DashboardInterval, MovementEntity } from "@inventory/shared";

import { errorBody, mockCurrentUser } from "./handlers";
import { mockMovements, mockProducts } from "./productHandlers";
import { mockLowStockThreshold } from "./settingsHandlers";

/**
 * `/dashboard/*`, shaped by the /shared contract and computed from the mock products and ledger
 * with the server's rules: active products only for current stock, RECEIVE/SHIP only for range
 * money, calendar days, Monday weeks or months in the requested zone, empty buckets zero-filled.
 * No `from` is all time, starting at the first movement.
 */

let failing = false;

export function resetMockDashboard(): void {
  failing = false;
}

/** Test seam: every dashboard request answers 500 until turned off, for the error states. */
export function setMockDashboardFailing(next: boolean): void {
  failing = next;
}

const round = (n: number) => Math.round(n * 100) / 100;
const DAY_MS = 86_400_000;

const failure = (code: Parameters<typeof errorBody>[0], message: string, status: number) =>
  HttpResponse.json(errorBody(code, message), { status });

function refuse() {
  if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
  if (failing) return new HttpResponse(null, { status: 500 });
  return undefined;
}

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

function within(movement: MovementEntity, from: Date | undefined, to: Date): boolean {
  const at = new Date(movement.createdAt);
  return (!from || at >= from) && at <= to;
}

/** `YYYY-MM-DD` of an instant in a zone. */
function dayIn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function nextBucket(start: string, interval: DashboardInterval): string {
  if (interval === "day") return shiftDay(start, 1);
  if (interval === "week") return shiftDay(start, 7);
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

function bucketOf(day: string, interval: DashboardInterval): string {
  if (interval === "day") return day;
  if (interval === "month") return `${day.slice(0, 8)}01`;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return shiftDay(day, -((weekday + 6) % 7));
}

function intervalFor(from: Date, to: Date): DashboardInterval {
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS);
  if (days <= 31) return "day";
  return days <= 366 ? "week" : "month";
}

export const dashboardMockHandlers: HttpHandler[] = [
  http.get("*/api/dashboard/summary", ({ request }) => {
    const refused = refuse();
    if (refused) return refused;
    const parsed = dashboardSchemas.dashboardRangeQuerySchema.safeParse(queryOf(request));
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const { from, to } = parsed.data;
    const threshold = mockLowStockThreshold();
    const active = mockProducts().filter((product) => !product.archivedAt);
    const moved = mockMovements().filter((m) => within(m, from, to));
    const sum = (pick: (m: MovementEntity) => number) => round(moved.reduce((total, m) => total + pick(m), 0));
    const income = sum((m) => (m.type === "SHIP" ? -m.delta * m.unitPrice : 0));
    const cogs = sum((m) => (m.type === "SHIP" ? -m.delta * m.unitCost : 0));
    return HttpResponse.json({
      data: {
        current: {
          activeProducts: active.length,
          stockValue: round(active.reduce((total, p) => total + p.quantity * p.costPrice, 0)),
          lowStockCount: active.filter((p) => p.quantity > 0 && p.quantity <= threshold).length,
          outOfStockCount: active.filter((p) => p.quantity === 0).length,
        },
        range: {
          inboundValue: sum((m) => (m.type === "RECEIVE" ? m.delta * m.unitCost : 0)),
          income,
          cogs,
          grossProfit: round(income - cogs),
        },
      },
    });
  }),

  http.get("*/api/dashboard/series", ({ request }) => {
    const refused = refuse();
    if (refused) return refused;
    const parsed = dashboardSchemas.dashboardSeriesQuerySchema.safeParse(queryOf(request));
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const { to, tz } = parsed.data;
    const firstMovement = mockMovements()
      .map((m) => new Date(m.createdAt))
      .filter((at) => at <= to)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const from = parsed.data.from ?? firstMovement ?? to;
    const interval = parsed.data.interval ?? intervalFor(from, to);
    const buckets = new Map<string, DashboardBucket>();
    const last = bucketOf(dayIn(to, tz), interval);
    for (let date = bucketOf(dayIn(from, tz), interval); date <= last; date = nextBucket(date, interval)) {
      buckets.set(date, { date, unitsIn: 0, unitsOut: 0, valueIn: 0, valueOut: 0 });
    }
    for (const m of mockMovements().filter((movement) => within(movement, from, to))) {
      const bucket = buckets.get(bucketOf(dayIn(new Date(m.createdAt), tz), interval));
      if (!bucket) continue;
      const units = Math.abs(m.delta);
      if (m.delta > 0) {
        bucket.unitsIn += units;
        bucket.valueIn = round(bucket.valueIn + units * m.unitCost);
      } else {
        bucket.unitsOut += units;
        bucket.valueOut = round(bucket.valueOut + units * m.unitCost);
      }
    }
    return HttpResponse.json({ data: { interval, buckets: [...buckets.values()] } });
  }),

  http.get("*/api/dashboard/alerts", ({ request }) => {
    const refused = refuse();
    if (refused) return refused;
    const parsed = dashboardSchemas.dashboardAlertsQuerySchema.safeParse(queryOf(request));
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const threshold = mockLowStockThreshold();
    const rows = mockProducts()
      .filter((p) => !p.archivedAt && p.quantity <= threshold)
      .sort((a, b) => a.quantity - b.quantity || a.title.localeCompare(b.title))
      .slice(0, parsed.data.limit)
      .map(({ _id, title, sku, unit, quantity }) => ({ _id, title, sku, unit, quantity }));
    return HttpResponse.json({ data: rows });
  }),
];
