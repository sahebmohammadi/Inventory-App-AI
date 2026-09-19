import { z } from "zod";
import { emailSchema, paginationQuerySchema, sortOrderSchema } from "./common";

const supplierNameSchema = z.string().trim().min(2).max(120);
const contactPersonSchema = z.string().trim().max(120);
const phoneSchema = z.string().trim().max(32);
const telegramHandleSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^@/, "Telegram handle must start with @");
const addressSchema = z.string().trim().max(300);
const notesSchema = z.string().trim().max(1000);

export const supplierCreateSchema = z.object({
  name: supplierNameSchema,
  contactPerson: contactPersonSchema.optional(),
  phone: phoneSchema.optional(),
  telegram: telegramHandleSchema.optional(),
  email: emailSchema.optional(),
  address: addressSchema.optional(),
  notes: notesSchema.optional(),
});

/** `null` clears an optional field; an absent key leaves it unchanged. */
export const supplierUpdateSchema = z.object({
  name: supplierNameSchema.optional(),
  contactPerson: contactPersonSchema.nullable().optional(),
  phone: phoneSchema.nullable().optional(),
  telegram: telegramHandleSchema.nullable().optional(),
  email: emailSchema.nullable().optional(),
  address: addressSchema.nullable().optional(),
  notes: notesSchema.nullable().optional(),
});

/** GET /suppliers — newest first unless asked otherwise. */
export const supplierQuerySchema = paginationQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(12),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["name", "createdAt"]).default("createdAt"),
  order: sortOrderSchema.default("desc"),
});

export const supplierEntitySchema = z.object({
  _id: z.string(),
  name: z.string(),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  telegram: z.string().optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

/** A list row. `productCount` includes archived products — `0` means it can be deleted. */
export const supplierListItemSchema = supplierEntitySchema.extend({
  productCount: z.number().int().min(0),
});
