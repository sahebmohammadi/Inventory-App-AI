import axios from "axios";

/** The on-hand quantity a 409 INSUFFICIENT_STOCK carried, if it carried one. */
export function onHandOf(error: unknown): number | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const body: unknown = error.response?.data;
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const details: unknown = (body.error as { details?: unknown }).details;
  if (typeof details !== "object" || details === null || !("onHand" in details)) return undefined;
  return typeof details.onHand === "number" ? details.onHand : undefined;
}
