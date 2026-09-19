import type { PageMeta } from "@inventory/shared";
import type { QueryFilter, Model } from "mongoose";

import { escapeRegex } from "../../lib/escapeRegex.js";

/** A case-insensitive, literal substring match of `search` against any of `fields`. */
export function searchFilter<T>(search: string | undefined, fields: (keyof T & string)[]): QueryFilter<T> {
  const term = search?.trim();
  if (!term) return {};
  const pattern = new RegExp(escapeRegex(term), "i");
  return { $or: fields.map((field) => ({ [field]: pattern })) } as QueryFilter<T>;
}

/** One page of a catalog collection, sorted with `_id` as the tiebreaker so pages never overlap. */
export async function findPage<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  { sortField, order, page, limit }: { sortField: string; order: "asc" | "desc"; page: number; limit: number },
) {
  const direction = order === "asc" ? 1 : -1;
  const [docs, total] = await Promise.all([
    model
      .find(filter)
      .sort({ [sortField]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit),
    model.countDocuments(filter),
  ]);
  const meta: PageMeta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  return { docs, meta };
}
