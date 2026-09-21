import axios from "axios";

import { errorCodeOf } from "@/lib/api";

/**
 * Friendly copy per contract code, following `userErrorMessage`'s convention: the server's own
 * `message` is never shown. INSUFFICIENT_STOCK is left to the caller, which knows the unit.
 */
const MESSAGES: Record<string, string> = {
  NOT_FOUND: "This product no longer exists.",
  PRODUCT_ARCHIVED: "This product is archived and can't take new movements.",
  DUPLICATE_SKU: "Another product already uses this SKU.",
  FORBIDDEN: "That isn't allowed for your account.",
};

/** `fallback` names what failed: "Could not archive the product. Please try again." */
export function productErrorMessage(error: unknown, fallback: string): string {
  const code = errorCodeOf(error);
  return (typeof code === "string" && MESSAGES[code]) || fallback;
}

/** The on-hand quantity a 409 INSUFFICIENT_STOCK carried, if it carried one. */
export function onHandOf(error: unknown): number | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const body: unknown = error.response?.data;
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const details: unknown = (body.error as { details?: unknown }).details;
  if (typeof details !== "object" || details === null || !("onHand" in details)) return undefined;
  return typeof details.onHand === "number" ? details.onHand : undefined;
}
