import { z } from "zod";
import { paginationQuerySchema, sortOrderSchema } from "./common";

export const categoryCreateSchema = z.object({
  title: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).optional(),
});

/** `null` clears an optional field; an absent key leaves it unchanged. */
export const categoryUpdateSchema = z.object({
  title: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

/** GET /categories — newest first unless asked otherwise. */
export const categoryQuerySchema = paginationQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(12),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["title", "createdAt"]).default("createdAt"),
  order: sortOrderSchema.default("desc"),
});

export const categoryEntitySchema = z.object({
  _id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

/** A list row. `productCount` includes archived products — `0` means it can be deleted. */
export const categoryListItemSchema = categoryEntitySchema.extend({
  productCount: z.number().int().min(0),
});
