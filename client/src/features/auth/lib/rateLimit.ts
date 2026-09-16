import { isAxiosError } from "axios";

export function isRateLimited(error: unknown): boolean {
  return (
    isAxiosError(error) &&
    error.response?.status === 429 &&
    error.response.data?.error?.code === "RATE_LIMITED"
  );
}

/**
 * Seconds to wait from a `429 RATE_LIMITED` answer — the error details, falling back to the
 * `Retry-After` header — or `undefined` when the error isn't one or carries no usable wait.
 */
export function retryAfterSeconds(error: unknown): number | undefined {
  if (!isAxiosError(error) || !isRateLimited(error)) return undefined;
  const seconds = Number(
    error.response?.data.error.details?.retryAfter ?? error.response?.headers["retry-after"],
  );
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/**
 * The message for a `429 RATE_LIMITED` answer, with the wait rounded up to whole minutes, or
 * `undefined` for any other error.
 */
export function rateLimitMessage(error: unknown): string | undefined {
  if (!isRateLimited(error)) return undefined;

  const retryAfter = retryAfterSeconds(error);
  if (retryAfter === undefined) {
    return "Too many attempts — try again later.";
  }

  const minutes = Math.ceil(retryAfter / 60);
  return `Too many attempts — try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
