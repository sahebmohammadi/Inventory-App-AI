import { z } from "zod";

/** 24-char hex Mongo ObjectId. */
export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const emailSchema = z.string().trim().toLowerCase().email();

/**
 * Password policy (PRD §3.3): min 10 chars, at least one letter and one digit, checked
 * against a short common-password denylist. Enforced identically client + server since
 * both import this schema.
 */
const COMMON_PASSWORD_DENYLIST = new Set([
  "password1",
  "password123",
  "1234567890",
  "qwertyuiop",
  "letmein123",
  "welcome123",
  "admin12345",
  "iloveyou12",
]);

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Za-z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one digit")
  .refine(
    (pw) => !COMMON_PASSWORD_DENYLIST.has(pw.toLowerCase()),
    "Password is too common",
  );

export const displayNameSchema = z.string().trim().min(2).max(80);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const sortOrderSchema = z.enum(["asc", "desc"]);
