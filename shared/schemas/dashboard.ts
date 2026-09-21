import { z } from "zod";

import { objectIdSchema } from "./common";
import { unitSchema } from "./products";

/** The longest range the dashboard reports on: a year, leap day included. */
export const DASHBOARD_MAX_RANGE_DAYS = 366;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const dashboardIntervalSchema = z.enum(["day", "week", "month"]);

/** An IANA zone the runtime knows, e.g. "Asia/Tehran". */
function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** No `from` means all time: since the first movement. */
const rangeFields = {
  from: z.coerce.date().optional(),
  to: z.coerce.date(),
};

function checkRange(range: { from?: Date; to: Date }, ctx: z.RefinementCtx): void {
  if (!range.from) return;
  const span = range.to.getTime() - range.from.getTime();
  if (span < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["to"], message: "The range ends before it starts" });
  } else if (span > DASHBOARD_MAX_RANGE_DAYS * DAY_MS + HOUR_MS) {
    // The hour is DST slack: 366 local days can be 366 days and an hour long.
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["to"],
      message: `The range can be at most ${DASHBOARD_MAX_RANGE_DAYS} days`,
    });
  }
}

/** GET /dashboard/summary — `from`/`to` are absolute instants the client chose in its own zone. */
export const dashboardRangeQuerySchema = z.object(rangeFields).superRefine(checkRange);

/**
 * GET /dashboard/series. Without `interval` the server picks from the span (from the first
 * movement when `from` is absent): day up to 31 days, week up to 366, month beyond. Buckets are
 * calendar days, ISO weeks (Monday first) or calendar months in `tz`.
 */
export const dashboardSeriesQuerySchema = z
  .object({
    ...rangeFields,
    interval: dashboardIntervalSchema.optional(),
    tz: z.string().refine(isTimeZone, "Unknown time zone").default("UTC"),
  })
  .superRefine(checkRange);

export const dashboardSummarySchema = z.object({
  /** As of now, whatever the range. Archived products are left out. */
  current: z.object({
    activeProducts: z.number().int().min(0),
    /** Σ quantity × today's costPrice. */
    stockValue: z.number(),
    /** 0 < quantity ≤ lowStockThreshold — the same rule as `stockStatus=low_stock`. */
    lowStockCount: z.number().int().min(0),
    outOfStockCount: z.number().int().min(0),
  }),
  /** Over the range, from each movement's own price snapshots. Adjustments count in none of them. */
  range: z.object({
    /** RECEIVE: Σ delta × unitCost. */
    inboundValue: z.number(),
    /** SHIP: Σ |delta| × unitPrice. */
    income: z.number(),
    /** SHIP: Σ |delta| × unitCost. */
    cogs: z.number(),
    /** income − cogs. */
    grossProfit: z.number(),
  }),
});

export const dashboardBucketSchema = z.object({
  /** The bucket's first calendar day in the requested zone, `YYYY-MM-DD` (the 1st for a month). */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Σ positive delta: RECEIVE plus positive ADJUSTMENT. */
  unitsIn: z.number().int().min(0),
  /** Σ |negative delta|: SHIP plus negative ADJUSTMENT. */
  unitsOut: z.number().int().min(0),
  /** unitsIn at each movement's unitCost. */
  valueIn: z.number(),
  /** unitsOut at each movement's unitCost — cost, not sale price, so the two sides compare. */
  valueOut: z.number(),
});

/**
 * Every bucket from the one holding `from` (or the first movement) to the one holding `to`,
 * empty ones as zeros.
 */
export const dashboardSeriesSchema = z.object({
  interval: dashboardIntervalSchema,
  buckets: z.array(dashboardBucketSchema),
});

export const dashboardAlertsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

/** An active product at or below the low-stock threshold. */
export const dashboardAlertSchema = z.object({
  _id: objectIdSchema,
  title: z.string(),
  sku: z.string(),
  unit: unitSchema,
  quantity: z.number().int().min(0),
});

/** Out of stock first, then ascending quantity. */
export const dashboardAlertListSchema = z.array(dashboardAlertSchema);
