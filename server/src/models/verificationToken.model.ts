import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type VerificationTokenPurpose = "EMAIL_VERIFY" | "PASSWORD_RESET" | "TELEGRAM_LINK";

export interface VerificationTokenAttrs {
  user: Types.ObjectId;
  purpose: VerificationTokenPurpose;
  tokenHash: string;
  payload?: Record<string, unknown>;
  expiresAt: Date;
  usedAt: Date | null;
}

export type VerificationTokenDoc = HydratedDocument<VerificationTokenAttrs>;

const verificationTokenSchema = new Schema<VerificationTokenAttrs>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: {
      type: String,
      enum: ["EMAIL_VERIFY", "PASSWORD_RESET", "TELEGRAM_LINK"],
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true },
    payload: { type: Schema.Types.Mixed },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  // connectDb syncs these indexes itself; autoIndex would race it and conflict on the old TTL.
  { timestamps: { createdAt: true, updatedAt: false }, autoIndex: false },
);

// `expiresAt` is the logical expiry; purging a week later keeps an expired token findable, so
// its link reports TOKEN_EXPIRED instead of looking unknown (TOKEN_INVALID).
const PURGE_AFTER_EXPIRY_SECONDS = 7 * 24 * 60 * 60;
verificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: PURGE_AFTER_EXPIRY_SECONDS });

export const VerificationToken = model<VerificationTokenAttrs>(
  "VerificationToken",
  verificationTokenSchema,
);

/** §3.7's TTL table: 24h verify · 60min reset · 30min link. */
export const VERIFICATION_TOKEN_TTL_MS: Record<VerificationTokenPurpose, number> = {
  EMAIL_VERIFY: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
  TELEGRAM_LINK: 30 * 60 * 1000,
};
