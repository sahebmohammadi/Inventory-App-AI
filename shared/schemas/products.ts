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
 * `quantity` is deliberately absent and the schema is strict: PATCH /products/:id rejects a
 * body carrying `quantity` with a 400 rather than accepting it as a writable field (PRD §5).
 */
export const productUpdateSchema = productCreateSchema
  .omit({ openingQuantity: true })
  .partial()
  /** `null` clears the image; an absent key leaves it. */
  .extend({ imageUrl: z.string().url().nullable().optional() })
  .strict();

export const productSortSchema = z.enum(["title", "salePrice", "quantity", "createdAt"]);

export const productQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional(),
  category: objectIdSchema.optional(),
  supplier: z.union([objectIdSchema, z.literal("unassigned")]).optional(),
  stockStatus: stockStatusSchema.optional(),
  sort: productSortSchema.default("createdAt"),
  order: sortOrderSchema.default("desc"),
  /** Active products by default; "true" is archived products only, never both. */
  archived: z.enum(["true", "false"]).default("false"),
});

export const bulkSupplierAssignSchema = z.object({
  productIds: z.array(objectIdSchema).min(1).max(100),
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

/** A list/detail row: the entity with its category and supplier resolved to display names. */
export const productListItemSchema = productEntitySchema
  .omit({ category: true, supplier: true, archivedBy: true })
  .extend({
    category: z.object({ _id: z.string(), title: z.string() }),
    supplier: z.object({ _id: z.string(), name: z.string() }).nullable(),
    archivedBy: z.object({ _id: z.string(), displayName: z.string() }).nullable(),
  });
