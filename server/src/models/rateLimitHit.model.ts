import { Schema, model, type HydratedDocument } from "mongoose";

export interface RateLimitHitAttrs {
  key: string;
  count: number;
  windowEndsAt: Date;
}

export type RateLimitHitDoc = HydratedDocument<RateLimitHitAttrs>;

const rateLimitHitSchema = new Schema<RateLimitHitAttrs>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true },
  // TTL index: purges finished windows. The limiter compares against `windowEndsAt` itself, so
  // a window that has ended but not yet been swept is never counted.
  windowEndsAt: { type: Date, required: true, expires: 0 },
});

export const RateLimitHit = model<RateLimitHitAttrs>("RateLimitHit", rateLimitHitSchema);
