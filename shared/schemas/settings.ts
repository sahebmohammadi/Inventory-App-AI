import { z } from "zod";

export const settingsPatchSchema = z.object({
  lowStockThreshold: z.number().int().min(0).optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
});

export const settingsEntitySchema = z.object({
  lowStockThreshold: z.number().int().min(0),
  currency: z.string(),
  updatedAt: z.string().datetime(),
});
