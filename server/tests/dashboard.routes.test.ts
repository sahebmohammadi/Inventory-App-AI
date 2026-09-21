import mongoose, { type Types } from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Category } from "../src/models/category.model.js";
import { Product } from "../src/models/product.model.js";
import { Settings } from "../src/models/settings.model.js";
import { StockMovement } from "../src/models/stockMovement.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { recordMovement, type RecordMovementInput } from "../src/services/stock.service.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { createProduct } from "./helpers/catalog.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
  await Promise.all([Category.init(), Product.init()]);
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Product.deleteMany({}),
    Settings.deleteMany({}),
    StockMovement.collection.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

const get = (actor: UserDoc, url: string) => withSession(request(app).get(`/api${url}`), sessionFor(actor));

/** Records a movement through the ledger, then back-dates it; the ledger itself only writes "now". */
async function movementAt(at: string, input: RecordMovementInput): Promise<void> {
  const movement = await recordMovement(input);
  await StockMovement.collection.updateOne({ _id: movement._id }, { $set: { createdAt: new Date(at) } });
}

async function stocked(userId: Types.ObjectId, quantity: number, overrides: { costPrice?: number } = {}) {
  const product = await createProduct(userId, overrides);
  if (quantity > 0) await recordMovement({ productId: product._id, type: "RECEIVE", quantity, userId });
  return product;
}

const range = (from: string, to: string) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

describe("GET /dashboard/summary", () => {
  it("reports current stock over active products only", async () => {
    const staff = await createAccount();
    await stocked(staff._id, 0);
    await stocked(staff._id, 5, { costPrice: 4 });
    await stocked(staff._id, 50, { costPrice: 2 });
    const archived = await stocked(staff._id, 3, { costPrice: 100 });
    await Product.updateOne({ _id: archived._id }, { archivedAt: new Date(), archivedBy: staff._id });

    const res = await get(staff, `/dashboard/summary?${range("2026-01-01T00:00:00Z", "2026-01-31T00:00:00Z")}`);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.current).toEqual({
      activeProducts: 3,
      stockValue: 120,
      lowStockCount: 1,
      outOfStockCount: 1,
    });
  });

  it("reads the low-stock threshold live", async () => {
    const staff = await createAccount();
    await stocked(staff._id, 5);
    await Settings.create({ lowStockThreshold: 4, currency: "USD" });

    const res = await get(staff, `/dashboard/summary?${range("2026-01-01T00:00:00Z", "2026-01-31T00:00:00Z")}`);

    expect(res.body.data.current.lowStockCount).toBe(0);
  });

  it("totals receipts and shipments in the range from their price snapshots, leaving adjustments out", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 4, salePrice: 10 });
    const userId = staff._id;
    await movementAt("2026-02-01T10:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 10, userId });
    await movementAt("2026-02-02T10:00:00Z", { productId: product._id, type: "SHIP", quantity: 3, userId });
    await movementAt("2026-02-03T10:00:00Z", {
      productId: product._id,
      type: "ADJUSTMENT",
      quantity: -1,
      reason: "Damaged",
      userId,
    });
    // Outside the range.
    await movementAt("2026-03-05T10:00:00Z", { productId: product._id, type: "SHIP", quantity: 2, userId });
    // Today's prices never rewrite history.
    await Product.updateOne({ _id: product._id }, { costPrice: 99, salePrice: 999 });

    const res = await get(staff, `/dashboard/summary?${range("2026-02-01T00:00:00Z", "2026-02-28T23:59:59.999Z")}`);

    expect(res.body.data.range).toEqual({ inboundValue: 40, income: 30, cogs: 12, grossProfit: 18 });
  });

  it("keeps an archived product's movements in the range totals", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 2.5 });
    await movementAt("2026-02-01T10:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 3, userId: staff._id });
    await Product.updateOne({ _id: product._id }, { archivedAt: new Date(), archivedBy: staff._id });

    const res = await get(staff, `/dashboard/summary?${range("2026-02-01T00:00:00Z", "2026-02-28T00:00:00Z")}`);

    expect(res.body.data.range.inboundValue).toBe(7.5);
  });

  it("rounds money to two decimals", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 0.1, salePrice: 0.2 });
    await movementAt("2026-02-01T10:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 3, userId: staff._id });

    const res = await get(staff, `/dashboard/summary?${range("2026-02-01T00:00:00Z", "2026-02-28T00:00:00Z")}`);

    expect(res.body.data.range.inboundValue).toBe(0.3);
    expect(res.body.data.current.stockValue).toBe(0.3);
  });

  it("totals every movement up to `to` when there is no `from`", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 4, salePrice: 10 });
    const userId = staff._id;
    await movementAt("2023-05-01T10:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 10, userId });
    await movementAt("2026-02-02T10:00:00Z", { productId: product._id, type: "SHIP", quantity: 3, userId });
    // After `to`.
    await movementAt("2026-03-05T10:00:00Z", { productId: product._id, type: "SHIP", quantity: 2, userId });

    const res = await get(staff, `/dashboard/summary?to=${encodeURIComponent("2026-02-28T23:59:59.999Z")}`);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.range).toEqual({ inboundValue: 40, income: 30, cogs: 12, grossProfit: 18 });
  });

  it("rejects a missing, backwards or over-long range", async () => {
    const staff = await createAccount();

    expect((await get(staff, "/dashboard/summary")).status).toBe(400);
    expect((await get(staff, "/dashboard/summary?from=2026-02-01T00:00:00Z")).status).toBe(400);
    expect((await get(staff, `/dashboard/summary?${range("2026-02-02T00:00:00Z", "2026-02-01T00:00:00Z")}`)).status).toBe(400);
    expect((await get(staff, `/dashboard/summary?${range("2025-01-01T00:00:00Z", "2026-02-01T00:00:00Z")}`)).status).toBe(400);
  });

  it("needs a session", async () => {
    const res = await request(app).get(`/api/dashboard/summary?${range("2026-02-01T00:00:00Z", "2026-02-02T00:00:00Z")}`);
    expect(res.status).toBe(401);
  });
});

describe("GET /dashboard/series", () => {
  it("buckets by day, zero-filling empty days, units and cost value both ways", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 4, salePrice: 10 });
    const userId = staff._id;
    await movementAt("2026-03-01T09:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 10, userId });
    await movementAt("2026-03-03T09:00:00Z", { productId: product._id, type: "SHIP", quantity: 3, userId });
    await movementAt("2026-03-03T10:00:00Z", {
      productId: product._id,
      type: "ADJUSTMENT",
      quantity: 2,
      reason: "Found stock",
      userId,
    });

    const res = await get(staff, `/dashboard/series?${range("2026-03-01T00:00:00Z", "2026-03-03T23:59:59.999Z")}`);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toEqual({
      interval: "day",
      buckets: [
        { date: "2026-03-01", unitsIn: 10, unitsOut: 0, valueIn: 40, valueOut: 0 },
        { date: "2026-03-02", unitsIn: 0, unitsOut: 0, valueIn: 0, valueOut: 0 },
        { date: "2026-03-03", unitsIn: 2, unitsOut: 3, valueIn: 8, valueOut: 12 },
      ],
    });
  });

  it("returns every bucket of an empty range", async () => {
    const staff = await createAccount();

    const res = await get(staff, `/dashboard/series?${range("2026-03-01T00:00:00Z", "2026-03-02T23:59:59.999Z")}`);

    expect(res.body.data.buckets.map((b: { date: string }) => b.date)).toEqual(["2026-03-01", "2026-03-02"]);
  });

  it("uses the viewer's calendar days", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    // 01:00 on 2 March in Tehran (+03:30), still 1 March in UTC.
    await movementAt("2026-03-01T21:30:00Z", { productId: product._id, type: "RECEIVE", quantity: 1, userId: staff._id });

    const res = await get(
      staff,
      `/dashboard/series?${range("2026-02-28T20:30:00Z", "2026-03-02T20:29:59.999Z")}&tz=Asia/Tehran`,
    );

    expect(res.body.data.buckets).toEqual([
      expect.objectContaining({ date: "2026-03-01", unitsIn: 0 }),
      expect.objectContaining({ date: "2026-03-02", unitsIn: 1 }),
    ]);
  });

  it("keeps one bucket per day across a daylight-saving change", async () => {
    const staff = await createAccount();

    // New York moves to EDT on 8 March 2026.
    const res = await get(
      staff,
      `/dashboard/series?${range("2026-03-07T05:00:00Z", "2026-03-10T03:59:59.999Z")}&tz=America/New_York`,
    );

    expect(res.body.data.buckets.map((b: { date: string }) => b.date)).toEqual([
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
    ]);
  });

  it("switches to Monday weeks beyond 31 days", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    // Sunday 8 March belongs to the week of Monday 2 March.
    await movementAt("2026-03-08T12:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 4, userId: staff._id });

    const res = await get(staff, `/dashboard/series?${range("2026-03-04T00:00:00Z", "2026-04-12T23:59:59.999Z")}`);

    expect(res.body.data.interval).toBe("week");
    expect(res.body.data.buckets.map((b: { date: string }) => b.date)).toEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
      "2026-03-30",
      "2026-04-06",
    ]);
    expect(res.body.data.buckets[0].unitsIn).toBe(4);
  });

  it("keeps Monday weeks whole across a daylight-saving change", async () => {
    const staff = await createAccount();

    // 1 Mar – 11 Apr 2026 in New York, which moves to EDT on 8 March.
    const res = await get(
      staff,
      `/dashboard/series?${range("2026-03-01T05:00:00Z", "2026-04-12T03:59:59.999Z")}&tz=America/New_York`,
    );

    expect(res.body.data.buckets.map((b: { date: string }) => b.date)).toEqual([
      "2026-02-23",
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
      "2026-03-30",
      "2026-04-06",
    ]);
  });

  it("stays on days for a whole 31-day month and honours an explicit interval", async () => {
    const staff = await createAccount();

    const march = await get(staff, `/dashboard/series?${range("2026-03-01T00:00:00Z", "2026-03-31T23:59:59.999Z")}`);
    const forced = await get(
      staff,
      `/dashboard/series?${range("2026-03-01T00:00:00Z", "2026-03-31T23:59:59.999Z")}&interval=week`,
    );

    const year = await get(staff, `/dashboard/series?${range("2025-03-01T00:00:00Z", "2026-02-28T23:59:59.999Z")}`);

    expect(year.body.data.interval).toBe("week");
    expect(march.body.data.interval).toBe("day");
    expect(march.body.data.buckets).toHaveLength(31);
    expect(forced.body.data.interval).toBe("week");
  });

  it("starts all time at the first movement and switches to months beyond a year", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    const userId = staff._id;
    await movementAt("2024-11-20T12:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 5, userId });
    await movementAt("2026-02-10T12:00:00Z", { productId: product._id, type: "SHIP", quantity: 2, userId });

    const res = await get(staff, `/dashboard/series?to=${encodeURIComponent("2026-02-28T23:59:59.999Z")}`);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.interval).toBe("month");
    const dates = res.body.data.buckets.map((b: { date: string }) => b.date);
    expect(dates[0]).toBe("2024-11-01");
    expect(dates.at(-1)).toBe("2026-02-01");
    expect(dates).toHaveLength(16);
    expect(res.body.data.buckets[0]).toMatchObject({ unitsIn: 5, valueIn: 20 });
    expect(res.body.data.buckets.at(-1)).toMatchObject({ unitsOut: 2, valueOut: 8 });
  });

  it("keeps a young ledger's all time on days", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    await movementAt("2026-02-26T12:00:00Z", { productId: product._id, type: "RECEIVE", quantity: 1, userId: staff._id });

    const res = await get(staff, `/dashboard/series?to=${encodeURIComponent("2026-02-28T23:59:59.999Z")}`);

    expect(res.body.data.interval).toBe("day");
    expect(res.body.data.buckets.map((b: { date: string }) => b.date)).toEqual(["2026-02-26", "2026-02-27", "2026-02-28"]);
  });

  it("gives an empty ledger's all time the one bucket holding `to`", async () => {
    const staff = await createAccount();

    const res = await get(staff, `/dashboard/series?to=${encodeURIComponent("2026-02-28T23:59:59.999Z")}`);

    expect(res.body.data).toEqual({
      interval: "day",
      buckets: [{ date: "2026-02-28", unitsIn: 0, unitsOut: 0, valueIn: 0, valueOut: 0 }],
    });
  });

  it("rejects an unknown time zone", async () => {
    const staff = await createAccount();

    const res = await get(staff, `/dashboard/series?${range("2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z")}&tz=Mars/Olympus`);

    expect(res.status).toBe(400);
  });
});

describe("GET /dashboard/alerts", () => {
  it("lists active products at or below the threshold, out of stock first, then by quantity", async () => {
    const staff = await createAccount();
    const seven = await stocked(staff._id, 7);
    const empty = await stocked(staff._id, 0);
    const two = await stocked(staff._id, 2);
    await stocked(staff._id, 11);
    const archived = await stocked(staff._id, 0);
    await Product.updateOne({ _id: archived._id }, { archivedAt: new Date(), archivedBy: staff._id });

    const res = await get(staff, "/dashboard/alerts");

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.map((row: { _id: string }) => row._id)).toEqual([
      empty._id.toString(),
      two._id.toString(),
      seven._id.toString(),
    ]);
    expect(res.body.data[0]).toEqual({
      _id: empty._id.toString(),
      title: empty.title,
      sku: empty.sku,
      unit: "PCS",
      quantity: 0,
    });
  });

  it("honours the limit and the live threshold", async () => {
    const staff = await createAccount();
    await stocked(staff._id, 0);
    await stocked(staff._id, 1);
    await stocked(staff._id, 3);
    await Settings.create({ lowStockThreshold: 2, currency: "USD" });

    expect((await get(staff, "/dashboard/alerts")).body.data).toHaveLength(2);
    expect((await get(staff, "/dashboard/alerts?limit=1")).body.data).toHaveLength(1);
    expect((await get(staff, "/dashboard/alerts?limit=0")).status).toBe(400);
  });
});
