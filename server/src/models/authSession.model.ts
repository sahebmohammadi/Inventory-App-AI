import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import type { AuthSessionStatus } from "@inventory/shared";

export type AuthSessionPurpose = "LOGIN" | "LINK_TELEGRAM";

export interface AuthSessionAttrs {
  sessionIdHash: string;
  nonceHash: string;
  purpose: AuthSessionPurpose;
  status: AuthSessionStatus;
  telegramId?: number;
  telegramUsername?: string;
  prefillDisplayName?: string;
  user: Types.ObjectId | null;
  otpHash?: string;
  otpExpiresAt?: Date;
  attempts: number;
  resends: number;
  completeAttempts: number;
  lastSentAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

export type AuthSessionDoc = HydratedDocument<AuthSessionAttrs>;

const authSessionSchema = new Schema<AuthSessionAttrs>(
  {
    sessionIdHash: { type: String, required: true, unique: true },
    nonceHash: { type: String, required: true, unique: true },
    purpose: { type: String, enum: ["LOGIN", "LINK_TELEGRAM"], required: true, default: "LOGIN" },
    status: {
      type: String,
      enum: ["AWAITING_START", "AWAITING_OTP", "AWAITING_PROFILE", "AWAITING_EMAIL_CONFIRM", "CONSUMED"],
      required: true,
      default: "AWAITING_START",
    },
    telegramId: { type: Number },
    telegramUsername: { type: String },
    prefillDisplayName: { type: String },
    user: { type: Schema.Types.ObjectId, ref: "User", default: null },
    otpHash: { type: String },
    otpExpiresAt: { type: Date },
    attempts: { type: Number, required: true, default: 0 },
    resends: { type: Number, required: true, default: 0 },
    completeAttempts: { type: Number, required: true, default: 0 },
    lastSentAt: { type: Date },
    // TTL index: MongoDB sweeps documents past `expiresAt`, but every read path also checks
    // it directly — the sweep runs on its own interval and isn't a substitute for the check.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

authSessionSchema.index({ purpose: 1, telegramId: 1, status: 1 });

export const AuthSession = model<AuthSessionAttrs>("AuthSession", authSessionSchema);
