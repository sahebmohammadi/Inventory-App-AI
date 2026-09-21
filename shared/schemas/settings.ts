import { z } from "zod";
import { objectIdSchema } from "./common";

/**
 * ISO 4217 codes the runtime can format — what the currency picker offers and the server accepts.
 * Empty on a runtime without `Intl.supportedValuesOf` (pre-2022 browsers), where any three-letter
 * code is accepted instead, so importing the contract never throws.
 */
export const supportedCurrencies: readonly string[] =
  typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : [];

const supportedCurrencySet = new Set(supportedCurrencies);

function isSupportedCurrency(code: string): boolean {
  return supportedCurrencySet.size === 0 ? /^[A-Z]{3}$/.test(code) : supportedCurrencySet.has(code);
}

export const settingsPatchSchema = z
  .object({
    lowStockThreshold: z.number().int().min(0).optional(),
    currency: z
      .string()
      .trim()
      .length(3)
      .toUpperCase()
      .refine(isSupportedCurrency, "Unsupported currency")
      .optional(),
  })
  .refine(
    (patch) => patch.lowStockThreshold !== undefined || patch.currency !== undefined,
    "Nothing to update",
  );

export const settingsEntitySchema = z.object({
  lowStockThreshold: z.number().int().min(0),
  currency: z.string(),
  /** Who last saved the settings; `null` while they are still the defaults nobody has edited. */
  updatedBy: z.object({ _id: objectIdSchema, displayName: z.string() }).nullable(),
  updatedAt: z.string().datetime(),
});
