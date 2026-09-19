import mongoose from "mongoose";

import { connectDb } from "../config/db.js";
import { catalogKey } from "../lib/catalogKey.js";
import { hashPassword } from "../lib/password.js";
import { Category } from "../models/category.model.js";
import { Supplier } from "../models/supplier.model.js";
import { User } from "../models/user.model.js";
import {
  SEED_CATEGORIES,
  SEED_PASSWORD,
  SEED_SUPPLIERS,
  SEED_USERS,
  type SeedUserDef,
} from "./data.js";

async function insertSeedUser(
  def: SeedUserDef,
  passwordHash: string,
  statusChangedBy: mongoose.Types.ObjectId | null,
) {
  return new User({
    displayName: def.displayName,
    email: def.email,
    passwordHash: def.withPassword ? passwordHash : undefined,
    telegramId: def.telegramId,
    role: def.role,
    status: def.status,
    emailVerified: def.emailVerified,
    emailVerifiedAt: def.emailVerified ? new Date() : null,
    mustChangePassword: false,
    statusReason: def.statusReason,
    statusChangedAt: def.status === "REJECTED" ? new Date() : null,
    statusChangedBy: def.status === "REJECTED" ? statusChangedBy : null,
    lastLoginAt: null,
  }).save();
}

/**
 * Upserted by uniqueness key rather than deleted and reinserted, so ids stay stable across
 * re-seeds and products created by hand in development keep their references. The key is set
 * here because `pre("validate")` doesn't run on `findOneAndUpdate`.
 */
async function seedCatalog(): Promise<void> {
  await Promise.all([Category.init(), Supplier.init()]);

  for (const category of SEED_CATEGORIES) {
    const titleKey = catalogKey(category.title);
    await Category.findOneAndUpdate(
      { titleKey },
      { $set: { ...category, titleKey } },
      { upsert: true, runValidators: true },
    );
  }
  for (const supplier of SEED_SUPPLIERS) {
    const nameKey = catalogKey(supplier.name);
    await Supplier.findOneAndUpdate(
      { nameKey },
      { $set: { ...supplier, nameKey } },
      { upsert: true, runValidators: true },
    );
  }

  console.log(`Seeded ${SEED_CATEGORIES.length} categories and ${SEED_SUPPLIERS.length} suppliers.`);
}

async function run(): Promise<void> {
  await connectDb();

  const emails = SEED_USERS.map((u) => u.email);
  await User.deleteMany({ email: { $in: emails } });

  const passwordHash = await hashPassword(SEED_PASSWORD);

  const [adminDef, ...restDefs] = SEED_USERS;
  if (!adminDef) {
    throw new Error("SEED_USERS is empty");
  }

  const admin = await insertSeedUser(adminDef, passwordHash, null);

  for (const def of restDefs) {
    await insertSeedUser(def, passwordHash, admin._id);
  }

  console.log(`Seeded ${SEED_USERS.length} users:`);
  for (const def of SEED_USERS) {
    console.log(`  ${def.email} — ${def.role}/${def.status}, verified=${def.emailVerified}`);
  }

  await seedCatalog();

  await mongoose.disconnect();
}

run().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
