import mongoose from "mongoose";

import { connectDb } from "../config/db.js";
import { catalogKey } from "../lib/catalogKey.js";
import { hashPassword } from "../lib/password.js";
import { Category } from "../models/category.model.js";
import { Supplier } from "../models/supplier.model.js";
import { User } from "../models/user.model.js";
import {
  NAMED_SEED_USERS,
  SEED_CATEGORIES,
  SEED_PASSWORD,
  SEED_SUPPLIERS,
  SEED_USERS,
  type SeedUserDef,
} from "./data.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

/**
 * `createdAt` and `lastLoginAt` are spread over the past months rather than all set to the seed
 * run, so the joined-date and last-login sorts order the list the way they will in production.
 * `save({ timestamps: false })` is what keeps Mongoose from overwriting the explicit dates.
 */
async function insertSeedUser(
  def: SeedUserDef,
  passwordHash: string,
  statusChangedBy: mongoose.Types.ObjectId | null,
) {
  const createdAt = daysAgo(def.createdDaysAgo);
  return new User({
    displayName: def.displayName,
    email: def.email,
    passwordHash: def.withPassword ? passwordHash : undefined,
    telegramId: def.telegramId,
    role: def.role,
    status: def.status,
    emailVerified: def.emailVerified,
    emailVerifiedAt: def.emailVerified ? createdAt : null,
    mustChangePassword: false,
    statusReason: def.statusReason,
    statusChangedAt: def.status === "REJECTED" ? createdAt : null,
    statusChangedBy: def.status === "REJECTED" ? statusChangedBy : null,
    lastLoginAt: def.lastLoginDaysAgo === null ? null : daysAgo(def.lastLoginDaysAgo),
    createdAt,
    updatedAt: createdAt,
  }).save({ timestamps: false });
}

/**
 * Matched by uniqueness key rather than deleted and reinserted, so ids stay stable across
 * re-seeds and products created by hand in development keep their references. New entries get a
 * `createdAt` staggered by their position in the array — first in the list is newest — which
 * gives the newest/oldest sort something real to order. The key is set here because
 * `pre("validate")` doesn't run on `findOneAndUpdate`.
 */
async function seedCatalog(): Promise<void> {
  await Promise.all([Category.init(), Supplier.init()]);

  for (const [index, category] of SEED_CATEGORIES.entries()) {
    const titleKey = catalogKey(category.title);
    const existing = await Category.findOne({ titleKey });
    if (existing) {
      existing.set({ ...category, titleKey });
      await existing.save();
      continue;
    }
    const createdAt = daysAgo(index * 3);
    await new Category({ ...category, titleKey, createdAt, updatedAt: createdAt }).save({
      timestamps: false,
    });
  }

  for (const [index, supplier] of SEED_SUPPLIERS.entries()) {
    const nameKey = catalogKey(supplier.name);
    const existing = await Supplier.findOne({ nameKey });
    if (existing) {
      existing.set({ ...supplier, nameKey });
      await existing.save();
      continue;
    }
    const createdAt = daysAgo(index * 4);
    await new Supplier({ ...supplier, nameKey, createdAt, updatedAt: createdAt }).save({
      timestamps: false,
    });
  }

  console.log(`Seeded ${SEED_CATEGORIES.length} categories and ${SEED_SUPPLIERS.length} suppliers.`);
}

function countBy(field: (def: SeedUserDef) => string): string {
  const counts = new Map<string, number>();
  for (const def of SEED_USERS) {
    const key = field(def);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => `${key}=${count}`).join(", ");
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

  const generated = SEED_USERS.length - NAMED_SEED_USERS.length;
  console.log(`Seeded ${SEED_USERS.length} users — ${NAMED_SEED_USERS.length} named:`);
  for (const def of NAMED_SEED_USERS) {
    console.log(`  ${def.email} — ${def.role}/${def.status}, verified=${def.emailVerified}`);
  }
  console.log(`  plus ${generated} generated accounts, so /users spans more than one page.`);
  console.log(`  status: ${countBy((def) => def.status)} · role: ${countBy((def) => def.role)}`);

  await seedCatalog();

  await mongoose.disconnect();
}

run().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
