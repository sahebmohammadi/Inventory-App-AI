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
  /** The product resolved for display in the ledger. */
  productRef: z.object({ _id: z.string(), title: z.string(), sku: z.string() }),
  type: movementTypeSchema,
  delta: z.number().int(),
  quantityAfter: z.number().int().min(0),
  reason: z.string().optional(),
  note: z.string().optional(),
  unitCost: z.number(),
  unitPrice: z.number(),
  /** Money moved, from the price snapshots: RECEIVE |delta| × unitCost, SHIP |delta| × unitPrice, ADJUSTMENT signed delta × unitCost. */
  value: z.number(),
  /** The acting user, populated for display (PRD §5). */
  createdBy: z.object({
    _id: z.string(),
    displayName: z.string(),
    email: z.string(),
    role: z.enum(["ADMIN", "STAFF"]),
  }),
  createdAt: z.string().datetime(),
});

/** The `data` of a movement list; the page's `PageMeta` travels in the envelope's `meta`. */
export const movementListResponseSchema = z.array(movementEntitySchema);

/** Totals over the whole active filter, not just the visible page (Task 4d). */
export const movementTotalsSchema = z.object({
  /** Σ positive delta: RECEIVE plus positive ADJUSTMENT. */
  unitsIn: z.number().int(),
  /** Σ |negative delta|: SHIP plus negative ADJUSTMENT. */
  unitsOut: z.number().int(),
  /** RECEIVE only: Σ delta × unitCost. */
  inboundValue: z.number(),
  /** SHIP only: Σ |delta| × unitPrice. */
  income: z.number(),
});

/** Someone who has written at least one Movement — the options for the ledger's user filter. */
export const movementAuthorSchema = z.object({
  _id: z.string(),
  displayName: z.string(),
});

export const movementAuthorListResponseSchema = z.array(movementAuthorSchema);
