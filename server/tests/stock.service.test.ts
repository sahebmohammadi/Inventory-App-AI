import mongoose, { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { connectDb } from "../src/config/db.js";
import { AppError } from "../src/lib/AppError.js";
import { Category } from "../src/models/category.model.js";
import { Product } from "../src/models/product.model.js";
import { StockMovement } from "../src/models/stockMovement.model.js";
import { User } from "../src/models/user.model.js";
import { recordMovement, reconcile } from "../src/services/stock.service.js";
import { createAccount } from "./helpers/accounts.js";
import { createProduct, driftQuantity } from "./helpers/catalog.js";

beforeAll(async () => {
  await connectDb();
  await StockMovement.init();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all([
    Product.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
    StockMovement.collection.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function setup(startingStock = 0) {
  const user = await createAccount();
  const product = await createProduct(user._id);
  if (startingStock > 0) {
    await recordMovement({
      productId: product._id,
      type: "RECEIVE",
      quantity: startingStock,
      userId: user._id,
    });
  }
  return { user, product };
}

async function quantityOf(id: Types.ObjectId): Promise<number> {
  const product = await Product.findById(id);
  return product?.quantity ?? NaN;
}

async function failureOf(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    return err as AppError;
  }
  throw new Error("expected the call to fail");
}

describe("recordMovement", () => {
  it("receives stock, attributes it, and stores the running balance", async () => {
    const { user, product } = await setup();

    const movement = await recordMovement({
      productId: product._id,
      type: "RECEIVE",
      quantity: 25,
      userId: user._id,
    });

    expect(movement.delta).toBe(25);
    expect(movement.quantityAfter).toBe(25);
    expect(movement.createdBy.toString()).toBe(user._id.toString());
    expect(await quantityOf(product._id)).toBe(25);
  });

  it("derives a negative delta for SHIP and lets ADJUSTMENT go either way", async () => {
    const { user, product } = await setup(10);

    const shipped = await recordMovement({ productId: product._id, type: "SHIP", quantity: 3, userId: user._id });
    const shrunk = await recordMovement({
      productId: product._id,
      type: "ADJUSTMENT",
      quantity: -2,
      reason: "Damaged in storage",
      userId: user._id,
    });
    const found = await recordMovement({
      productId: product._id,
      type: "ADJUSTMENT",
      quantity: 4,
      reason: "Recount found extras",
      userId: user._id,
    });

    expect([shipped.delta, shrunk.delta, found.delta]).toEqual([-3, -2, 4]);
    expect(found.quantityAfter).toBe(9);
    expect(await quantityOf(product._id)).toBe(9);
  });

  it("refuses to run without a userId", async () => {
    const { product } = await setup();

    await expect(
      recordMovement({
        productId: product._id,
        type: "RECEIVE",
        quantity: 1,
        userId: undefined as unknown as string,
      }),
    ).rejects.toThrow(/userId/);
    expect(await StockMovement.countDocuments()).toBe(0);
  });

  it("rejects a non-positive quantity for RECEIVE and SHIP, and an ADJUSTMENT without a reason", async () => {
    const { user, product } = await setup(5);

    for (const type of ["RECEIVE", "SHIP"] as const) {
      const error = await failureOf(recordMovement({ productId: product._id, type, quantity: -3, userId: user._id }));
      expect(error.code).toBe("VALIDATION_ERROR");
    }
    const noReason = await failureOf(
      recordMovement({ productId: product._id, type: "ADJUSTMENT", quantity: 1, userId: user._id }),
    );
    expect(noReason.code).toBe("VALIDATION_ERROR");
    expect(await quantityOf(product._id)).toBe(5);
  });

  it("returns INSUFFICIENT_STOCK with onHand and leaves the quantity alone", async () => {
    const { user, product } = await setup(4);

    const error = await failureOf(recordMovement({ productId: product._id, type: "SHIP", quantity: 10, userId: user._id }));

    expect(error.code).toBe("INSUFFICIENT_STOCK");
    expect(error.details).toMatchObject({ onHand: 4 });
    expect(await quantityOf(product._id)).toBe(4);
    expect(await StockMovement.countDocuments()).toBe(1);
  });

  it("applies the no-negative rule to a negative ADJUSTMENT too", async () => {
    const { user, product } = await setup(2);

    const error = await failureOf(
      recordMovement({ productId: product._id, type: "ADJUSTMENT", quantity: -3, reason: "Write-off", userId: user._id }),
    );

    expect(error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("freezes archived products, and archived beats insufficient stock", async () => {
    const { user, product } = await setup(1);
    await Product.updateOne({ _id: product._id }, { archivedAt: new Date(), archivedBy: user._id });

    const receive = await failureOf(recordMovement({ productId: product._id, type: "RECEIVE", quantity: 1, userId: user._id }));
    const ship = await failureOf(recordMovement({ productId: product._id, type: "SHIP", quantity: 50, userId: user._id }));

    expect(receive.code).toBe("PRODUCT_ARCHIVED");
    expect(ship.code).toBe("PRODUCT_ARCHIVED");
  });

  it("returns NOT_FOUND for an unknown product", async () => {
    const { user } = await setup();

    const error = await failureOf(
      recordMovement({ productId: new Types.ObjectId(), type: "RECEIVE", quantity: 1, userId: user._id }),
    );

    expect(error.code).toBe("NOT_FOUND");
  });

  it("snapshots prices, so later edits don't rewrite history", async () => {
    const { user, product } = await setup(5);

    await Product.updateOne({ _id: product._id }, { costPrice: 6, salePrice: 15 });
    const later = await recordMovement({ productId: product._id, type: "SHIP", quantity: 1, userId: user._id });

    const first = await StockMovement.findOne({ type: "RECEIVE" });
    expect([first?.unitCost, first?.unitPrice]).toEqual([4, 10]);
    expect([later.unitCost, later.unitPrice]).toEqual([6, 15]);
  });

  it("backdates an entry when the seed asks for occurredAt", async () => {
    const { user, product } = await setup();
    const occurredAt = new Date("2026-06-01T09:00:00Z");

    const movement = await recordMovement({
      productId: product._id,
      type: "RECEIVE",
      quantity: 1,
      userId: user._id,
      occurredAt,
    });

    expect(movement.createdAt.toISOString()).toBe(occurredAt.toISOString());
  });

  it("never lets concurrent SHIPs take stock below zero", async () => {
    const { user, product } = await setup(5);

    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        recordMovement({ productId: product._id, type: "SHIP", quantity: 1, userId: user._id }),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected.every((r) => (r.reason as AppError).code === "INSUFFICIENT_STOCK")).toBe(true);
    expect(await quantityOf(product._id)).toBe(0);
    expect((await reconcile({ fix: false })).mismatches).toEqual([]);
  });

  it("reverses the quantity change when the movement can't be written", async () => {
    const { user, product } = await setup(5);
    vi.spyOn(StockMovement.prototype, "save").mockRejectedValueOnce(new Error("insert failed"));

    await expect(
      recordMovement({ productId: product._id, type: "SHIP", quantity: 2, userId: user._id }),
    ).rejects.toThrow("insert failed");

    expect(await quantityOf(product._id)).toBe(5);
  });

  it("logs and rethrows the original error when the reversal fails too", async () => {
    const { user, product } = await setup(5);
    vi.spyOn(StockMovement.prototype, "save").mockRejectedValueOnce(new Error("insert failed"));
    vi.spyOn(Product, "updateOne").mockRejectedValueOnce(new Error("db gone"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      recordMovement({ productId: product._id, type: "SHIP", quantity: 2, userId: user._id }),
    ).rejects.toThrow("insert failed");

    expect(log).toHaveBeenCalled();
    expect((await reconcile({ fix: false })).mismatches).toHaveLength(1);
  });
});

describe("the ledger is append-only", () => {
  it("refuses updates and deletes", async () => {
    const { user, product } = await setup(3);
    const movement = await StockMovement.findOne({ product: product._id });
    if (!movement) throw new Error("no movement");

    await expect(StockMovement.updateOne({ _id: movement._id }, { delta: 99 })).rejects.toThrow(/immutable/);
    await expect(StockMovement.deleteMany({})).rejects.toThrow(/immutable/);
    movement.note = "edited";
    await expect(movement.save()).rejects.toThrow(/immutable/);
    await expect(movement.deleteOne()).rejects.toThrow(/immutable/);
    expect(await StockMovement.countDocuments()).toBe(1);
    expect(user).toBeDefined();
  });

  it("refuses an entry with no author", async () => {
    const { product } = await setup();

    await expect(
      new StockMovement({
        product: product._id,
        type: "RECEIVE",
        delta: 1,
        quantityAfter: 1,
        unitCost: 1,
        unitPrice: 1,
      }).save(),
    ).rejects.toThrow(/createdBy/);
  });
});

describe("Product.quantity", () => {
  it("can't be set on create", async () => {
    const user = await createAccount();

    await expect(createProduct(user._id, { quantity: 50 })).rejects.toThrow(/RECEIVE/);
  });
});

describe("reconcile", () => {
  it("reports zero mismatches after 200 random movements", async () => {
    const user = await createAccount();
    const products = await Promise.all(Array.from({ length: 5 }, () => createProduct(user._id)));
    const types = ["RECEIVE", "SHIP", "ADJUSTMENT"] as const;

    for (let i = 0; i < 200; i += 1) {
      const product = products[Math.floor(Math.random() * products.length)];
      const type = types[Math.floor(Math.random() * types.length)];
      if (!product || !type) continue;
      const magnitude = 1 + Math.floor(Math.random() * 8);
      const quantity = type === "ADJUSTMENT" && Math.random() < 0.5 ? -magnitude : magnitude;
      await recordMovement({ productId: product._id, type, quantity, reason: "Cycle count", userId: user._id }).catch(
        (err: unknown) => {
          if (!(err instanceof AppError) || err.code !== "INSUFFICIENT_STOCK") throw err;
        },
      );
    }

    expect(await reconcile({ fix: false })).toEqual({ checked: 5, mismatches: [] });
  });

  it("reports a drifted product, and only repairs it on request", async () => {
    const { product } = await setup(10);
    await driftQuantity(product._id, 99);

    const report = await reconcile({ fix: false });
    expect(report.mismatches).toEqual([
      { productId: product._id.toString(), sku: product.sku, quantity: 99, ledgerSum: 10 },
    ]);
    expect(report.fixed).toBeUndefined();
    expect(await quantityOf(product._id)).toBe(99);

    const repaired = await reconcile({ fix: true });
    expect(repaired.fixed).toBe(1);
    expect(await quantityOf(product._id)).toBe(10);
    expect((await reconcile({ fix: false })).mismatches).toEqual([]);
  });

  it("treats a product with no movements as a ledger sum of zero", async () => {
    const user = await createAccount();
    const product = await createProduct(user._id);
    await driftQuantity(product._id, 3);

    const report = await reconcile({ fix: false });

    expect(report.mismatches).toMatchObject([{ quantity: 3, ledgerSum: 0 }]);
  });

  it("leaves a recently touched product alone when repairing, since a write may be in flight", async () => {
    const { product } = await setup(10);
    await Product.updateOne({ _id: product._id }, { $set: { quantity: 99 } });

    const report = await reconcile({ fix: true });

    expect(report.mismatches).toHaveLength(1);
    expect(report.fixed).toBe(0);
    expect(await quantityOf(product._id)).toBe(99);
  });
});
