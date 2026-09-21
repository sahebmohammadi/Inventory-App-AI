import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import type { MovementType } from "@inventory/shared";

export interface StockMovementAttrs {
  product: Types.ObjectId;
  type: MovementType;
  /** Signed: RECEIVE > 0, SHIP < 0, ADJUSTMENT either way. Never 0. */
  delta: number;
  /** The product's running balance after this movement. */
  quantityAfter: number;
  reason?: string;
  note?: string;
  /** Snapshot of `product.costPrice` at write time. */
  unitCost: number;
  /** Snapshot of `product.salePrice` at write time. */
  unitPrice: number;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export type StockMovementDoc = HydratedDocument<StockMovementAttrs>;

const stockMovementSchema = new Schema<StockMovementAttrs>(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    type: { type: String, enum: ["RECEIVE", "SHIP", "ADJUSTMENT"], required: true },
    delta: {
      type: Number,
      required: true,
      validate: {
        validator: (n: number) => Number.isInteger(n) && n !== 0,
        message: "delta must be a non-zero integer",
      },
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "quantityAfter must be an integer" },
    },
    reason: { type: String },
    note: { type: String },
    unitCost: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    // No default and no placeholder: an unattributed movement must fail to save (rule 1).
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index({ createdBy: 1, createdAt: -1 });

stockMovementSchema.pre("validate", function checkDirection() {
  if (this.type === "RECEIVE" && this.delta < 0) throw new Error("RECEIVE delta must be positive");
  if (this.type === "SHIP" && this.delta > 0) throw new Error("SHIP delta must be negative");
});

// The ledger is append-only: a saved movement can't be changed or removed through Mongoose.
stockMovementSchema.pre("save", function refuseUpdate() {
  if (!this.isNew) throw new Error("StockMovement is immutable");
});
stockMovementSchema.pre(
  [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "findOneAndReplace",
    "replaceOne",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete",
  ],
  function refuseQueryWrite() {
    throw new Error("StockMovement is immutable");
  },
);
stockMovementSchema.pre("deleteOne", { document: true, query: false }, function refuseDocDelete() {
  throw new Error("StockMovement is immutable");
});

export const StockMovement = model<StockMovementAttrs>("StockMovement", stockMovementSchema);
