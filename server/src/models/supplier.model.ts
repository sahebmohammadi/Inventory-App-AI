import { Schema, model, type HydratedDocument } from "mongoose";

import { catalogKey } from "../lib/catalogKey.js";

export interface SupplierAttrs {
  name: string;
  /** `catalogKey(name)` — what the unique index compares. */
  nameKey: string;
  contactPerson?: string;
  phone?: string;
  telegram?: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type SupplierDoc = HydratedDocument<SupplierAttrs>;

const supplierSchema = new Schema<SupplierAttrs>(
  {
    name: { type: String, required: true },
    nameKey: { type: String, required: true, unique: true },
    contactPerson: { type: String },
    phone: { type: String },
    telegram: { type: String },
    email: { type: String },
    address: { type: String },
    notes: { type: String },
  },
  { timestamps: true },
);

// Backs the default list order (newest first, `_id` as tiebreaker).
supplierSchema.index({ createdAt: -1, _id: -1 });

supplierSchema.pre("validate", function setNameKey() {
  this.nameKey = catalogKey(this.name);
});

export const Supplier = model<SupplierAttrs>("Supplier", supplierSchema);
