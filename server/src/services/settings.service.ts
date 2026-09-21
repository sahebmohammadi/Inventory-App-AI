import type { Settings as SettingsEntity, SettingsPatchInput } from "@inventory/shared";
import type { Types } from "mongoose";

import { DEFAULT_SETTINGS, SETTINGS_ID, Settings, type SettingsDoc } from "../models/settings.model.js";

interface Author {
  _id: Types.ObjectId;
  displayName: string;
}

function toEntity(doc: SettingsDoc): SettingsEntity {
  const updatedBy = doc.updatedBy as unknown as Author | null;
  return {
    lowStockThreshold: doc.lowStockThreshold,
    currency: doc.currency,
    updatedBy: updatedBy ? { _id: updatedBy._id.toString(), displayName: updatedBy.displayName } : null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * The single Settings document, created with the PRD defaults the first time anything reads it.
 * Read on every call — no cache — so a threshold change applies on the very next request.
 */
export async function loadSettings(): Promise<SettingsDoc> {
  // `$setOnInsert` only, so a read never overwrites saved values; the fixed `_id` means
  // concurrent first reads converge on one document.
  const doc = await Settings.findOneAndUpdate(
    { _id: SETTINGS_ID },
    { $setOnInsert: { ...DEFAULT_SETTINGS, updatedBy: null } },
    { upsert: true, returnDocument: "after" },
  );
  return doc as SettingsDoc;
}

/** GET /settings */
export async function getSettings(): Promise<SettingsEntity> {
  const doc = await loadSettings();
  await doc.populate({ path: "updatedBy", select: "displayName" });
  return toEntity(doc);
}

/** PATCH /settings — upserts too, so saving works before anything has read the settings. */
export async function updateSettings(patch: SettingsPatchInput, userId: Types.ObjectId): Promise<SettingsEntity> {
  // Defaults only for the fields this patch leaves out: `$set` and `$setOnInsert` can't share a path.
  const defaultsForUnpatched = Object.fromEntries(
    Object.entries(DEFAULT_SETTINGS).filter(([field]) => !(field in patch)),
  );
  const doc = await Settings.findOneAndUpdate(
    { _id: SETTINGS_ID },
    { $set: { ...patch, updatedBy: userId }, $setOnInsert: defaultsForUnpatched },
    { upsert: true, returnDocument: "after", runValidators: true },
  ).populate({ path: "updatedBy", select: "displayName" });
  // An upsert with `returnDocument: "after"` always yields the document.
  return toEntity(doc as SettingsDoc);
}
