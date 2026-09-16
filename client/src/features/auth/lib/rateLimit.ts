import { isAxiosError } from "axios";

/**
 * The message for a `429 RATE_LIMITED` answer, with the wait rounded up to whole minutes, or
 * `undefined` for any other error. `retryAfter` comes from the error details, falling back to
 * the `Retry-After` header.
 */
export function rateLimitMessage(error: unknown): string | undefined {
  if (!isAxiosError(error) || error.response?.status !== 429) return undefined;
  if (error.response.data?.error?.code !== "RATE_LIMITED") return undefined;

  const retryAfterSeconds = Number(
    error.response.data.error.details?.retryAfter ?? error.response.headers["retry-after"],
  );
  if (!Number.isFinite(retryAfterSeconds) || retryAfterSeconds <= 0) {
    return "Too many attempts — try again later.";
  }

  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `Too many attempts — try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
