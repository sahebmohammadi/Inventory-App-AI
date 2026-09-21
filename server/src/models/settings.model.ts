import { Schema, model, type HydratedDocument, type Types } from "mongoose";

/** The one document's `_id`: a fixed key makes a second Settings document impossible. */
export const SETTINGS_ID = "global";

export interface SettingsAttrs {
  _id: typeof SETTINGS_ID;
  lowStockThreshold: number;
  currency: string;
  /** Null until someone saves the settings (the defaults written on first read have no author). */
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SettingsDoc = HydratedDocument<SettingsAttrs>;

/** PRD §5 defaults. */
export const DEFAULT_SETTINGS = { lowStockThreshold: 10, currency: "USD" } as const;

const settingsSchema = new Schema<SettingsAttrs>(
  {
    _id: { type: String, enum: [SETTINGS_ID], default: SETTINGS_ID },
    lowStockThreshold: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

export const Settings = model<SettingsAttrs>("Settings", settingsSchema);
