import bcrypt from "bcrypt";
import mongoose from "mongoose";

import { connectDb } from "../config/db.js";
import { User } from "../models/user.model.js";
import { SEED_PASSWORD, SEED_USERS, type SeedUserDef } from "./data.js";

const BCRYPT_COST = 12;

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

async function run(): Promise<void> {
  await connectDb();

  const emails = SEED_USERS.map((u) => u.email);
  await User.deleteMany({ email: { $in: emails } });

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, BCRYPT_COST);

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

  await mongoose.disconnect();
}

run().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
