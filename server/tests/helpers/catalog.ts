import { Types } from "mongoose";

import { Category } from "../../src/models/category.model.js";
import { Product, type ProductAttrs } from "../../src/models/product.model.js";

let counter = 0;

/** Inserts a Product at quantity 0; stock only ever arrives through `recordMovement()`. */
export async function createProduct(
  createdBy: Types.ObjectId,
  overrides: Partial<ProductAttrs> = {},
) {
  counter += 1;
  const n = counter;
  const category =
    overrides.category ??
    (await Category.create({ title: `Cat ${n}`, titleKey: `cat ${n}` }))._id;
  return Product.create({
    title: `Product ${n}`,
    sku: `SKU-${n}`,
    category,
    costPrice: 4,
    salePrice: 10,
    createdBy,
    ...overrides,
  });
}

/** Corrupts a projection the way a crashed write would, long enough ago to be past the repair grace. */
export async function driftQuantity(id: Types.ObjectId, quantity: number): Promise<void> {
  await Product.updateOne(
    { _id: id },
    { $set: { quantity, updatedAt: new Date(Date.now() - 60_000) } },
    { timestamps: false },
  );
}
