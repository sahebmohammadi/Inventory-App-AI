import type { Types } from "mongoose";

import { Product } from "../../models/product.model.js";

/**
 * How many products reference a category or supplier. Archived products count too: deleting a
 * record an archived product still points at would break that product's history.
 *
 * It is the only catalog code that touches products.
 */
export type ProductReference = "category" | "supplier";

export function countProductsReferencing(
  field: ProductReference,
  id: Types.ObjectId,
): Promise<number> {
  return Product.countDocuments({ [field]: id });
}

/** Product counts for a page of records, keyed by id string; missing ids have none. */
export async function productCountsFor(
  field: ProductReference,
  ids: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await Product.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}
