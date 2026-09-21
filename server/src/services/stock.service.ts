import { Types } from "mongoose";
import { movementSchemas, type MovementType } from "@inventory/shared";

import { AppError } from "../lib/AppError.js";
import { Product } from "../models/product.model.js";
import { StockMovement, type StockMovementDoc } from "../models/stockMovement.model.js";

/*
 * The stock ledger's write side. This file is the only code in the repo that writes
 * `product.quantity` (root CLAUDE.md rule 1): `recordMovement()` for every movement, and
 * `repairQuantity()` for bringing the projection back in line with the ledger.
 */

export interface RecordMovementInput {
  productId: string | Types.ObjectId;
  type: MovementType;
  /** A magnitude for RECEIVE and SHIP; signed for ADJUSTMENT. */
  quantity: number;
  reason?: string;
  note?: string;
  /** Who is doing this. Required: there is no system account and no default. */
  userId: string | Types.ObjectId;
  /** Backdates the entry. For the seed script only — no HTTP route or schema exposes it. */
  occurredAt?: Date;
}

function signedDelta(type: MovementType, quantity: number): number {
  if (type === "ADJUSTMENT") return quantity;
  if (quantity <= 0) {
    throw new AppError("VALIDATION_ERROR", "Validation failed", {
      fieldErrors: { quantity: [`${type} quantity must be positive`] },
    });
  }
  return type === "RECEIVE" ? quantity : -quantity;
}

/** Why the guarded update matched nothing. Archived beats insufficient stock. */
async function explainGuardMiss(productId: Types.ObjectId, delta: number): Promise<AppError> {
  const product = await Product.findById(productId).select("quantity archivedAt").lean();
  if (!product) return new AppError("NOT_FOUND", "Product not found");
  if (product.archivedAt) return new AppError("PRODUCT_ARCHIVED", "Product is archived");
  return new AppError("INSUFFICIENT_STOCK", "Not enough stock on hand", {
    onHand: product.quantity,
    requested: -delta,
  });
}

async function undoQuantityChange(productId: Types.ObjectId, delta: number): Promise<void> {
  try {
    // Undoing a receipt must not push the balance below zero if stock has since shipped.
    const filter = delta > 0 ? { _id: productId, quantity: { $gte: delta } } : { _id: productId };
    const result = await Product.updateOne(filter, { $inc: { quantity: -delta } });
    if (result.matchedCount === 0) throw new Error("compensation matched no product");
  } catch (err) {
    console.error(
      `recordMovement: could not undo quantity change of ${delta} on product ${productId.toString()}; run /admin/reconcile`,
      err,
    );
  }
}

export async function recordMovement(input: RecordMovementInput): Promise<StockMovementDoc> {
  if (!input.userId || !Types.ObjectId.isValid(input.userId)) {
    throw new Error("recordMovement requires a userId");
  }

  const parsed = movementSchemas.movementCreateSchema.safeParse({
    productId: input.productId.toString(),
    type: input.type,
    quantity: input.quantity,
    reason: input.reason,
    note: input.note,
  });
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Validation failed", parsed.error.flatten());
  }

  const productId = new Types.ObjectId(parsed.data.productId);
  const delta = signedDelta(parsed.data.type, parsed.data.quantity);

  // The guard: only an unarchived product with enough stock is updated, in one atomic step.
  const updated = await Product.findOneAndUpdate(
    { _id: productId, archivedAt: null, ...(delta < 0 ? { quantity: { $gte: -delta } } : {}) },
    { $inc: { quantity: delta } },
    { returnDocument: "after" },
  );
  if (!updated) throw await explainGuardMiss(productId, delta);

  try {
    return await new StockMovement({
      product: productId,
      type: parsed.data.type,
      delta,
      quantityAfter: updated.quantity,
      reason: parsed.data.reason,
      note: parsed.data.note,
      // Read from the same document the $inc returned, so the price can't change in between.
      unitCost: updated.costPrice,
      unitPrice: updated.salePrice,
      createdBy: new Types.ObjectId(input.userId),
      createdAt: input.occurredAt ?? new Date(),
    }).save({ timestamps: false });
  } catch (err) {
    await undoQuantityChange(productId, delta);
    throw err;
  }
}

export interface ReconcileMismatch {
  productId: string;
  sku: string;
  quantity: number;
  ledgerSum: number;
}

export interface ReconcileReport {
  checked: number;
  mismatches: ReconcileMismatch[];
  /** Present only when a repair was requested: how many products were corrected. */
  fixed?: number;
}

async function findMismatches(): Promise<ReconcileMismatch[]> {
  const rows = await Product.aggregate<{ _id: Types.ObjectId; sku: string; quantity: number; ledgerSum: number }>([
    {
      $lookup: {
        from: StockMovement.collection.name,
        localField: "_id",
        foreignField: "product",
        pipeline: [{ $group: { _id: null, sum: { $sum: "$delta" } } }],
        as: "ledger",
      },
    },
    { $project: { sku: 1, quantity: 1, ledgerSum: { $ifNull: [{ $first: "$ledger.sum" }, 0] } } },
    { $match: { $expr: { $ne: ["$quantity", "$ledgerSum"] } } },
    { $sort: { sku: 1 } },
  ]);
  return rows.map((row) => ({
    productId: row._id.toString(),
    sku: row.sku,
    quantity: row.quantity,
    ledgerSum: row.ledgerSum,
  }));
}

/**
 * Between the `$inc` and the movement insert in `recordMovement()`, a healthy product looks
 * drifted. Every `$inc` bumps `updatedAt`, so a product touched within this window is left alone
 * by a repair (it is still reported); a real drift is still there on the next run.
 */
const IN_FLIGHT_GRACE_MS = 5000;

/** Points `quantity` back at the ledger sum — the ledger is the truth. Returns whether it changed. */
async function repairQuantity(mismatch: ReconcileMismatch): Promise<boolean> {
  // Never repair to a negative balance; that is ledger corruption a person has to look at.
  if (mismatch.ledgerSum < 0) return false;
  const result = await Product.updateOne(
    {
      _id: mismatch.productId,
      // Conditional on what we saw, so a movement landing since the check isn't overwritten.
      quantity: mismatch.quantity,
      updatedAt: { $lt: new Date(Date.now() - IN_FLIGHT_GRACE_MS) },
    },
    { $set: { quantity: mismatch.ledgerSum } },
  );
  return result.modifiedCount === 1;
}

/** Compares every product's `quantity` with the sum of its ledger deltas. */
export async function reconcile({ fix }: { fix: boolean }): Promise<ReconcileReport> {
  const checked = await Product.countDocuments();
  const mismatches = await findMismatches();
  if (!fix) return { checked, mismatches };

  let fixed = 0;
  for (const mismatch of mismatches) {
    if (await repairQuantity(mismatch)) fixed += 1;
  }
  return { checked, mismatches, fixed };
}
