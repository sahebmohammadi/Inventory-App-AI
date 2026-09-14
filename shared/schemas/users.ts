import { z } from "zod";
import { accountStatusSchema, roleSchema } from "./auth";

export const userQuerySchema = z.object({
  status: accountStatusSchema.optional(),
  role: roleSchema.optional(),
  verified: z.coerce.boolean().optional(),
  search: z.string().optional(),
});

export const userPatchSchema = z.object({
  role: roleSchema.optional(),
  status: accountStatusSchema.optional(),
  statusReason: z.string().max(300).optional(),
});
