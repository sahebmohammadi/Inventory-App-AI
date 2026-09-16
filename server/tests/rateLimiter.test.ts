import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { connectDb } from "../src/config/db.js";
import { AppError } from "../src/lib/AppError.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { consumeRateLimit } from "../src/services/rateLimit/rateLimiter.service.js";

const WINDOW_MS = 15 * 60 * 1000;

async function consumeAndCatch(key: string, limit: number): Promise<AppError | undefined> {
  try {
    await consumeRateLimit(key, limit, WINDOW_MS);
    return undefined;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
}

beforeAll(async () => {
  await connectDb();
  // The atomic upsert relies on the unique `key` index; build it before any concurrent hits.
  await RateLimitHit.init();
});

afterEach(async () => {
  vi.useRealTimers();
  await RateLimitHit.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("consumeRateLimit", () => {
  it("allows hits up to the limit and throws RATE_LIMITED with retryAfter on the first one over", async () => {
    for (let i = 0; i < 3; i++) {
      expect(await consumeAndCatch("login:ip:1.2.3.4", 3)).toBeUndefined();
    }

    const error = await consumeAndCatch("login:ip:1.2.3.4", 3);

    expect(error?.code).toBe("RATE_LIMITED");
    expect(error?.details?.retryAfter).toBeGreaterThan(0);
    expect(error?.details?.retryAfter).toBeLessThanOrEqual(WINDOW_MS / 1000);
  });

  it("counts each key separately", async () => {
    await consumeAndCatch("login:ip:1.2.3.4", 1);

    expect(await consumeAndCatch("login:ip:5.6.7.8", 1)).toBeUndefined();
    expect(await consumeAndCatch("register:ip:1.2.3.4", 1)).toBeUndefined();
  });

  it("reports retryAfter as the time left until the fixed window ends", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await consumeAndCatch("key", 1);

    vi.setSystemTime(Date.now() + 10 * 60 * 1000);
    const error = await consumeAndCatch("key", 1);

    expect(error?.details?.retryAfter).toBe(5 * 60);
  });

  it("resets the count once the window has ended", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await consumeAndCatch("key", 2);
    await consumeAndCatch("key", 2);
    expect((await consumeAndCatch("key", 2))?.code).toBe("RATE_LIMITED");

    vi.setSystemTime(Date.now() + WINDOW_MS + 1000);

    expect(await consumeAndCatch("key", 2)).toBeUndefined();
    expect(await consumeAndCatch("key", 2)).toBeUndefined();
    expect((await consumeAndCatch("key", 2))?.code).toBe("RATE_LIMITED");
  });

  it("never lets concurrent hits slip past the limit", async () => {
    const errors = await Promise.all(Array.from({ length: 12 }, () => consumeAndCatch("burst", 5)));

    expect(errors.filter((error) => error === undefined)).toHaveLength(5);
    expect(errors.filter((error) => error?.code === "RATE_LIMITED")).toHaveLength(7);
  });
});
