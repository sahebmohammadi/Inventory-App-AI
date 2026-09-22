import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import type { AccountStatus, Role } from "@inventory/shared";

import { AppError } from "../lib/AppError.js";

export type EmailMessageType =
  | "EMAIL_VERIFY"
  | "PASSWORD_RESET"
  | "TELEGRAM_LINK"
  | "ACCOUNT_STATUS_CHANGED"
  | "ACCOUNT_ROLE_CHANGED";

export interface UserAttrs {
  displayName: string;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: Date | null;
  /** The admin who verified the email by hand (the pre-Brevo escape hatch); null otherwise. */
  emailVerifiedManuallyBy: Types.ObjectId | null;
  passwordHash?: string;
  telegramId?: number;
  telegramUsername?: string;
  role: Role;
  status: AccountStatus;
  mustChangePassword: boolean;
  statusReason?: string;
  statusChangedAt: Date | null;
  statusChangedBy: Types.ObjectId | null;
  lastLoginAt: Date | null;
  /** Set by email Dispatch on a permanent send failure; cleared by the Account's next successful send. */
  lastEmailFailedAt: Date | null;
  lastEmailFailedType: EmailMessageType | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<UserAttrs>;

const userSchema = new Schema<UserAttrs>(
  {
    displayName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: { type: Boolean, required: true, default: false },
    emailVerifiedAt: { type: Date, default: null },
    emailVerifiedManuallyBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    passwordHash: { type: String },
    telegramId: { type: Number, unique: true, sparse: true },
    telegramUsername: { type: String },
    role: { type: String, enum: ["ADMIN", "STAFF"], required: true, default: "STAFF" },
    status: {
      type: String,
      enum: ["PENDING", "ACTIVE", "REJECTED"],
      required: true,
      default: "PENDING",
    },
    mustChangePassword: { type: Boolean, required: true, default: false },
    statusReason: { type: String, maxlength: 300 },
    statusChangedAt: { type: Date, default: null },
    statusChangedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastLoginAt: { type: Date, default: null },
    lastEmailFailedAt: { type: Date, default: null },
    lastEmailFailedType: { type: String, default: null },
  },
  { timestamps: true },
);

/**
 * Credential invariant (PRD §3.2): every user holds at least one of passwordHash/telegramId.
 * `pre("validate")` runs on both `.save()` and `Model.create()`, before Mongoose's own
 * required-field checks, so this fires no matter which entry point is used.
 */
/** Shared by the `displayName` index and the query that sorts on it — they must agree. */
export const DISPLAY_NAME_COLLATION = { locale: "en", strength: 2 } as const;

userSchema.pre("validate", function () {
  if (!this.passwordHash && this.telegramId == null) {
    throw new AppError("LAST_CREDENTIAL", "A user must have at least one sign-in credential");
  }
});

// Backs the /users status filter and the newest-first order within it.
userSchema.index({ status: 1, createdAt: -1 });
// The /users sort presets. `_id` is the tiebreaker findPage adds, in both directions; the
// unfiltered default sort needs its own index, since the one above is prefixed by `status`.
userSchema.index({ createdAt: -1, _id: -1 });
userSchema.index({ lastLoginAt: -1, _id: -1 });
// Case-insensitive, so "ada patel" files with the A's rather than after every capital letter.
// `listUsers` sorts with this same collation; an index only serves a query that matches it.
userSchema.index({ displayName: 1, _id: 1 }, { collation: DISPLAY_NAME_COLLATION });

export const User = model<UserAttrs>("User", userSchema);
