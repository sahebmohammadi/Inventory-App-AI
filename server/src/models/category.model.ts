import { Schema, model, type HydratedDocument } from "mongoose";

import { catalogKey } from "../lib/catalogKey.js";

export interface CategoryAttrs {
  title: string;
  /** `catalogKey(title)` — what the unique index compares. */
  titleKey: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CategoryDoc = HydratedDocument<CategoryAttrs>;

const categorySchema = new Schema<CategoryAttrs>(
  {
    title: { type: String, required: true },
    titleKey: { type: String, required: true, unique: true },
    description: { type: String },
  },
  { timestamps: true },
);

// Backs the default list order (newest first, `_id` as tiebreaker).
categorySchema.index({ createdAt: -1, _id: -1 });

categorySchema.pre("validate", function setTitleKey() {
  this.titleKey = catalogKey(this.title);
});

export const Category = model<CategoryAttrs>("Category", categorySchema);
