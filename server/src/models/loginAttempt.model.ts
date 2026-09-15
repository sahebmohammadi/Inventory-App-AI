import { Schema, model, type HydratedDocument } from "mongoose";

export interface LoginAttemptAttrs {
  email: string;
  ip?: string;
  success: boolean;
  createdAt: Date;
}

export type LoginAttemptDoc = HydratedDocument<LoginAttemptAttrs>;

const loginAttemptSchema = new Schema<LoginAttemptAttrs>({
  email: { type: String, required: true, lowercase: true, trim: true },
  ip: { type: String },
  success: { type: Boolean, required: true },
  createdAt: { type: Date, required: true, default: () => new Date() },
});

// Backs the lockout query: most recent attempts for one email, newest first.
loginAttemptSchema.index({ email: 1, createdAt: -1 });
// TTL well past the 15-minute lock window — keeps the collection small without racing the lock.
loginAttemptSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 });

export const LoginAttempt = model<LoginAttemptAttrs>("LoginAttempt", loginAttemptSchema);
