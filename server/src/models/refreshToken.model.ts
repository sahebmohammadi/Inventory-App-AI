import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface RefreshTokenAttrs {
  user: Types.ObjectId;
  jti: string;
  family: string;
  tokenHash: string;
  userAgent?: string;
  ip?: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export type RefreshTokenDoc = HydratedDocument<RefreshTokenAttrs>;

const refreshTokenSchema = new Schema<RefreshTokenAttrs>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jti: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true },
    userAgent: { type: String },
    ip: { type: String },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// TTL: Mongo removes the document once its own clock passes `expiresAt`.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = model<RefreshTokenAttrs>("RefreshToken", refreshTokenSchema);
