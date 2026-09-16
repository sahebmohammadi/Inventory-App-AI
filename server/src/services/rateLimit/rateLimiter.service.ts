import { AppError } from "../../lib/AppError.js";
import { RateLimitHit } from "../../models/rateLimitHit.model.js";

/**
 * Consumes one hit for `key` in a fixed window of `windowMs`, throwing `RATE_LIMITED` with
 * `retryAfter` (seconds until the window ends) once the count passes `limit`.
 *
 * One atomic upsert does both "increment the live window" and "start a new window when the
 * old one has ended", so concurrent hits can't race each other past the limit. `now` comes
 * from `Date`, not Mongo's `$$NOW`, so tests can cross a window by faking `Date` alone.
 */
export async function consumeRateLimit(key: string, limit: number, windowMs: number): Promise<void> {
  const now = new Date();
  const windowIsLive = { $gt: ["$windowEndsAt", now] };

  const hit = await RateLimitHit.findOneAndUpdate(
    { key },
    [
      {
        $set: {
          count: { $cond: [windowIsLive, { $add: ["$count", 1] }, 1] },
          windowEndsAt: { $cond: [windowIsLive, "$windowEndsAt", new Date(now.getTime() + windowMs)] },
        },
      },
    ],
    { upsert: true, returnDocument: "after", updatePipeline: true },
  );

  if (hit.count > limit) {
    throw new AppError("RATE_LIMITED", "Too many attempts. Please try again later.", {
      retryAfter: Math.max(1, Math.ceil((hit.windowEndsAt.getTime() - now.getTime()) / 1000)),
    });
  }
}
