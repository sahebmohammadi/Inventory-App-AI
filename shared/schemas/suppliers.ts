import { z } from "zod";
import { emailSchema } from "./common";

export const supplierCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(32).optional(),
  telegram: z
    .string()
    .trim()
    .max(64)
    .regex(/^@/, "Telegram handle must start with @")
    .optional(),
  email: emailSchema.optional(),
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const supplierUpdateSchema = supplierCreateSchema.partial();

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
