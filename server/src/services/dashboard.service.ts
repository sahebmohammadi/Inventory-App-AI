import type {
  DashboardAlert,
  DashboardAlertsQuery,
  DashboardInterval,
  DashboardRangeQuery,
  DashboardSeries,
  DashboardSeriesQuery,
  DashboardSummary,
} from "@inventory/shared";

import { roundMoney } from "../lib/money.js";
import { Product } from "../models/product.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { getLowStockThreshold } from "./lowStockThreshold.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const LONGEST_DAILY_RANGE_DAYS = 31;
const LONGEST_WEEKLY_RANGE_DAYS = 366;

/**
 * Days for up to a month, weeks for up to a year (sub-PRD 05 §2), months beyond — only all time
 * gets that long. Rounding, not ceiling: a custom range ends a millisecond before midnight and
 * may carry a DST hour either way.
 */
export function intervalFor(from: Date, to: Date): DashboardInterval {
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS);
  if (days <= LONGEST_DAILY_RANGE_DAYS) return "day";
  return days <= LONGEST_WEEKLY_RANGE_DAYS ? "week" : "month";
}

/** No `from` is all time. */
function inRange({ from, to }: DashboardRangeQuery) {
  return { createdAt: { ...(from ? { $gte: from } : {}), $lte: to } };
}

/** Where all time starts: the first movement, or `to` itself on an empty ledger. */
async function startOf({ from, to }: DashboardRangeQuery): Promise<Date> {
  if (from) return from;
  const first = await StockMovement.findOne({ createdAt: { $lte: to } })
    .sort({ createdAt: 1 })
    .select("createdAt")
    .lean();
  return first?.createdAt ?? to;
}

async function currentStock(): Promise<DashboardSummary["current"]> {
  const threshold = await getLowStockThreshold();
  const [row] = await Product.aggregate<DashboardSummary["current"]>([
    { $match: { archivedAt: null } },
    {
      $group: {
        _id: null,
        activeProducts: { $sum: 1 },
        stockValue: { $sum: { $multiply: ["$quantity", "$costPrice"] } },
        lowStockCount: {
          $sum: { $cond: [{ $and: [{ $gt: ["$quantity", 0] }, { $lte: ["$quantity", threshold] }] }, 1, 0] },
        },
        outOfStockCount: { $sum: { $cond: [{ $eq: ["$quantity", 0] }, 1, 0] } },
      },
    },
  ]);
  return {
    activeProducts: row?.activeProducts ?? 0,
    stockValue: roundMoney(row?.stockValue ?? 0),
    lowStockCount: row?.lowStockCount ?? 0,
    outOfStockCount: row?.outOfStockCount ?? 0,
  };
}

async function rangeMoney(query: DashboardRangeQuery): Promise<DashboardSummary["range"]> {
  const [row] = await StockMovement.aggregate<{ inboundValue: number; income: number; cogs: number }>([
    { $match: { ...inRange(query), type: { $in: ["RECEIVE", "SHIP"] } } },
    {
      $group: {
        _id: null,
        inboundValue: {
          $sum: { $cond: [{ $eq: ["$type", "RECEIVE"] }, { $multiply: ["$delta", "$unitCost"] }, 0] },
        },
        income: {
          $sum: { $cond: [{ $eq: ["$type", "SHIP"] }, { $multiply: [{ $abs: "$delta" }, "$unitPrice"] }, 0] },
        },
        cogs: {
          $sum: { $cond: [{ $eq: ["$type", "SHIP"] }, { $multiply: [{ $abs: "$delta" }, "$unitCost"] }, 0] },
        },
      },
    },
  ]);
  const income = roundMoney(row?.income ?? 0);
  const cogs = roundMoney(row?.cogs ?? 0);
  return {
    inboundValue: roundMoney(row?.inboundValue ?? 0),
    income,
    cogs,
    grossProfit: roundMoney(income - cogs),
  };
}

/** GET /dashboard/summary */
export async function getDashboardSummary(query: DashboardRangeQuery): Promise<DashboardSummary> {
  const [current, range] = await Promise.all([currentStock(), rangeMoney(query)]);
  return { current, range };
}

/**
 * The bucket an instant falls in, as its first local calendar day stored at UTC midnight.
 * Zone-free dates let `$densify` step whole days or weeks without a DST hour splitting a bucket.
 */
function bucketKey(dateField: string, interval: DashboardInterval, timezone: string) {
  return {
    $let: {
      vars: {
        start: {
          $dateTrunc: { date: dateField, unit: interval, timezone, ...(interval === "week" ? { startOfWeek: "monday" } : {}) },
        },
      },
      in: {
        $dateFromParts: {
          year: { $year: { date: "$$start", timezone } },
          month: { $month: { date: "$$start", timezone } },
          day: { $dayOfMonth: { date: "$$start", timezone } },
        },
      },
    },
  };
}

/** GET /dashboard/series — stock in vs out per bucket, every bucket in the range present. */
export async function getDashboardSeries(query: DashboardSeriesQuery): Promise<DashboardSeries> {
  const from = await startOf(query);
  const interval = query.interval ?? intervalFor(from, query.to);
  const unitsIn = { $cond: [{ $gt: ["$delta", 0] }, "$delta", 0] };
  const unitsOut = { $cond: [{ $lt: ["$delta", 0] }, { $abs: "$delta" }, 0] };

  const buckets = await StockMovement.aggregate<DashboardSeries["buckets"][number]>([
    { $match: inRange({ from, to: query.to }) },
    {
      $project: {
        at: "$createdAt",
        unitsIn,
        unitsOut,
        valueIn: { $multiply: [unitsIn, "$unitCost"] },
        valueOut: { $multiply: [unitsOut, "$unitCost"] },
      },
    },
    // The range's two ends join as empty rows, so `$densify` fills from the first bucket to the last.
    { $unionWith: { pipeline: [{ $documents: [{ at: from }, { at: query.to }] }] } },
    {
      $group: {
        _id: bucketKey("$at", interval, query.tz),
        unitsIn: { $sum: "$unitsIn" },
        unitsOut: { $sum: "$unitsOut" },
        valueIn: { $sum: "$valueIn" },
        valueOut: { $sum: "$valueOut" },
      },
    },
    { $set: { key: "$_id" } },
    { $unset: "_id" },
    { $densify: { field: "key", range: { step: 1, unit: interval, bounds: "full" } } },
    { $sort: { key: 1 } },
    {
      $project: {
        _id: 0,
        date: { $dateToString: { date: "$key", format: "%Y-%m-%d" } },
        unitsIn: { $ifNull: ["$unitsIn", 0] },
        unitsOut: { $ifNull: ["$unitsOut", 0] },
        valueIn: { $ifNull: ["$valueIn", 0] },
        valueOut: { $ifNull: ["$valueOut", 0] },
      },
    },
  ]);

  return {
    interval,
    buckets: buckets.map((bucket) => ({
      ...bucket,
      valueIn: roundMoney(bucket.valueIn),
      valueOut: roundMoney(bucket.valueOut),
    })),
  };
}

/** GET /dashboard/alerts — the products that need restocking first. */
export async function listDashboardAlerts({ limit }: DashboardAlertsQuery): Promise<DashboardAlert[]> {
  const threshold = await getLowStockThreshold();
  const products = await Product.find({ archivedAt: null, quantity: { $lte: threshold } })
    .select("title sku unit quantity")
    .sort({ quantity: 1, title: 1, _id: 1 })
    .limit(limit)
    .lean();
  return products.map(({ _id, title, sku, unit, quantity }) => ({
    _id: _id.toString(),
    title,
    sku,
    unit,
    quantity,
  }));
}
