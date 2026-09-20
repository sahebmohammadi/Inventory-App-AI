import { z } from "zod";
import { accountStatusSchema, roleSchema } from "./auth";
import { paginationQuerySchema, sortOrderSchema } from "./common";

/** GET /users — newest first unless asked otherwise; `limit` keeps the shared default of 20. */
export const userQuerySchema = paginationQuerySchema.extend({
  status: accountStatusSchema.optional(),
  role: roleSchema.optional(),
  verified: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["createdAt", "displayName", "lastLoginAt"]).default("createdAt"),
  order: sortOrderSchema.default("desc"),
});

/**
 * PATCH /users/:id. A rejection must say why: the reason is the only thing `/rejected` can show
 * the person it shut out. Every other transition ignores it.
 */
export const userPatchSchema = z
  .object({
    role: roleSchema.optional(),
    status: accountStatusSchema.optional(),
    statusReason: z.string().max(300).optional(),
  })
  .superRefine((patch, ctx) => {
    if (patch.status === "REJECTED" && !patch.statusReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["statusReason"],
        message: "A rejection needs a reason",
      });
    }
  });

/** POST /users/:id/password/temp — the only time the plaintext is ever returned. */
export const tempPasswordResponseSchema = z.object({
  temporaryPassword: z.string(),
});
