import type { PageMeta } from "@inventory/shared";
import type { mongo, QueryFilter, Model } from "mongoose";

import { escapeRegex } from "./escapeRegex.js";

/** A case-insensitive, literal substring match of `search` against any of `fields`. */
export function searchFilter<T>(search: string | undefined, fields: (keyof T & string)[]): QueryFilter<T> {
  const term = search?.trim();
  if (!term) return {};
  const pattern = new RegExp(escapeRegex(term), "i");
  return { $or: fields.map((field) => ({ [field]: pattern })) } as QueryFilter<T>;
}

/**
 * One page of a collection, sorted with `_id` as the tiebreaker so pages never overlap.
 *
 * `collation` is for sorting a human-readable string field: without one MongoDB compares bytes,
 * which files every capitalised name ahead of every lowercase one. It must match the collation
 * of the index backing that sort, or the index can't serve it.
 */
export async function findPage<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  {
    sortField,
    order,
    page,
    limit,
    collation,
  }: {
    sortField: string;
    order: "asc" | "desc";
    page: number;
    limit: number;
    collation?: mongo.CollationOptions;
  },
) {
  const direction = order === "asc" ? 1 : -1;
  const pageQuery = model
    .find(filter)
    .sort({ [sortField]: direction, _id: direction })
    .skip((page - 1) * limit)
    .limit(limit);
  const [docs, total] = await Promise.all([
    collation ? pageQuery.collation(collation) : pageQuery,
    model.countDocuments(filter),
  ]);
  const meta: PageMeta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  return { docs, meta };
}
