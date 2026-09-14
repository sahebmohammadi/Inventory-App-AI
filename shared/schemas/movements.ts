import { z } from "zod";
import { objectIdSchema, paginationQuerySchema } from "./common";

export const movementTypeSchema = z.enum(["RECEIVE", "SHIP", "ADJUSTMENT"]);

/**
 * `quantity` is a non-zero integer. RECEIVE/SHIP directions are enforced by `type` at the
 * service layer (`recordMovement()`); ADJUSTMENT may be signed either way. `reason` is
 * required only for ADJUSTMENT (PRD §5) — expressed here as a refinement so both sides
 * share the exact rule instead of the client re-deriving it.
 */
export const movementCreateSchema = z
  .object({
    productId: objectIdSchema,
    type: movementTypeSchema,
    quantity: z.number().int().refine((n) => n !== 0, "Quantity cannot be zero"),
    reason: z.string().trim().min(4).max(200).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => data.type !== "ADJUSTMENT" || !!data.reason,
    { message: "Reason is required for an adjustment", path: ["reason"] },
  );

export const movementQuerySchema = paginationQuerySchema.extend({
  product: objectIdSchema.optional(),
  type: movementTypeSchema.optional(),
  user: objectIdSchema.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const movementEntitySchema = z.object({
  _id: z.string(),
  product: z.string(),
  type: movementTypeSchema,
  delta: z.number().int(),
  quantityAfter: z.number().int().min(0),
  reason: z.string().optional(),
  note: z.string().optional(),
  unitCost: z.number(),
  unitPrice: z.number(),
  createdBy: z.string(),
  createdAt: z.string().datetime(),
});
