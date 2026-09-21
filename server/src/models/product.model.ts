import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import type { Unit } from "@inventory/shared";

export interface ProductAttrs {
  title: string;
  sku: string;
  category: Types.ObjectId;
  supplier: Types.ObjectId | null;
  unit: Unit;
  costPrice: number;
  salePrice: number;
  /** A projection of the stock ledger — written only by `stock.service.ts`. */
  quantity: number;
  imageUrl?: string;
  archivedAt: Date | null;
  archivedBy: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ProductDoc = HydratedDocument<ProductAttrs>;

const productSchema = new Schema<ProductAttrs>(
  {
    title: { type: String, required: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", default: null },
    unit: { type: String, enum: ["PCS", "KG", "G", "L", "BOX", "PACK"], default: "PCS" },
    costPrice: { type: Number, required: true, min: 0 },
    salePrice: { type: Number, required: true, min: 0 },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: "quantity must be an integer" },
    },
    imageUrl: { type: String },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

productSchema.index({ category: 1, archivedAt: 1 });
productSchema.index({ supplier: 1, archivedAt: 1 });
productSchema.index({ archivedAt: 1, quantity: 1 });
productSchema.index({ title: "text", sku: "text" });

// An opening balance is a RECEIVE movement, never a field set on create (PRD §5).
productSchema.pre("validate", function rejectOpeningQuantity() {
  if (this.isNew && this.quantity !== 0) {
    throw new Error("quantity starts at 0; record a RECEIVE movement for an opening balance");
  }
});

export const Product = model<ProductAttrs>("Product", productSchema);
