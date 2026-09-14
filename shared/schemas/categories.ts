import { z } from "zod";

export const categoryCreateSchema = z.object({
  title: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).optional(),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

export const categoryEntitySchema = z.object({
  _id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
