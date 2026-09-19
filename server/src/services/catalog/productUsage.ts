import mongoose, { type Types } from "mongoose";

/**
 * How many products reference a category or supplier. Archived products count too: deleting a
 * record an archived product still points at would break that product's history.
 *
 * The Product model arrives in Task 4a; until then this reads the `products` collection by the
 * field names PRD §5 fixes. It is the only catalog code that touches products.
 */
export type ProductReference = "category" | "supplier";

function products() {
  return mongoose.connection.collection("products");
}

export function countProductsReferencing(
  field: ProductReference,
  id: Types.ObjectId,
): Promise<number> {
  return products().countDocuments({ [field]: id });
}

/** Product counts for a page of records, keyed by id string; missing ids have none. */
export async function productCountsFor(
  field: ProductReference,
  ids: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await products()
    .aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { [field]: { $in: ids } } },
      { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    ])
    .toArray();
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}
