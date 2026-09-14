import { z } from "zod";
import { objectIdSchema, paginationQuerySchema, sortOrderSchema } from "./common";

export const unitSchema = z.enum(["PCS", "KG", "G", "L", "BOX", "PACK"]);

export const stockStatusSchema = z.enum([
  "all",
  "in_stock",
  "low_stock",
  "out_of_stock",
]);

export const productCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(1),
  category: objectIdSchema,
  supplier: objectIdSchema.nullable().optional(),
  unit: unitSchema.default("PCS"),
  costPrice: z.number().min(0),
  salePrice: z.number().min(0),
  imageUrl: z.string().url().optional(),
  /** Writes one RECEIVE movement on create — never a field on the Product document. */
  openingQuantity: z.number().int().min(0).optional(),
});

/**
 * `quantity` is deliberately absent — PATCH /products/:id must silently ignore any
 * `quantity` in the body (PRD §5), never accept it as a writable field.
 */
export const productUpdateSchema = productCreateSchema
  .omit({ openingQuantity: true })
  .partial();

export const productQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional(),
  category: objectIdSchema.optional(),
  supplier: z.union([objectIdSchema, z.literal("unassigned")]).optional(),
  stockStatus: stockStatusSchema.optional(),
  sort: z.string().optional(),
  order: sortOrderSchema.optional(),
  archived: z.coerce.boolean().optional(),
});

export const bulkSupplierAssignSchema = z.object({
  productIds: z.array(objectIdSchema).min(1),
  supplierId: objectIdSchema.nullable(),
});

export const productMovementsQuerySchema = paginationQuerySchema.extend({
  type: z.enum(["RECEIVE", "SHIP", "ADJUSTMENT"]).optional(),
});

export const productEntitySchema = z.object({
  _id: z.string(),
  title: z.string(),
  sku: z.string(),
  category: z.string(),
  supplier: z.string().nullable(),
  unit: unitSchema,
  costPrice: z.number(),
  salePrice: z.number(),
  quantity: z.number().int(),
  imageUrl: z.string().optional(),
  archivedAt: z.string().datetime().nullable(),
  archivedBy: z.string().nullable().optional(),
  createdBy: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
