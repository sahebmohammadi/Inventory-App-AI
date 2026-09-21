import mongoose from "mongoose";

import { connectDb } from "../config/db.js";
import { catalogKey } from "../lib/catalogKey.js";
import { hashPassword } from "../lib/password.js";
import { Category } from "../models/category.model.js";
import { Product } from "../models/product.model.js";
import { DEFAULT_SETTINGS, SETTINGS_ID, Settings } from "../models/settings.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { Supplier } from "../models/supplier.model.js";
import { recordMovement } from "../services/stock.service.js";
import { planArchive } from "./archive.js";
import { createRng, planMovements } from "./movements.js";
import { User } from "../models/user.model.js";
import {
  NAMED_SEED_USERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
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

/**
 * Wipes and rebuilds the products and the ledger. The seed users get new ids on every run, so
 * movements kept from an earlier run would point at authors that no longer exist; and the ledger
 * can't be partially rebuilt without breaking the quantity it produced. The wipe goes through
 * the collection because the StockMovement model refuses deletes.
 *
 * Every opening balance is a RECEIVE through `recordMovement()`, attributed to `author`.
 * Products are created at 0 and dated before their opening balance, which is 95 days back so
 * Task 4c's 90-day history sits on top of it.
 */
async function seedProducts(author: mongoose.Types.ObjectId): Promise<void> {
  await Promise.all([Product.init(), StockMovement.init()]);
  await Promise.all([Product.deleteMany({}), StockMovement.collection.deleteMany({})]);

  const categories = new Map(
    (await Category.find()).map((category) => [category.title, category._id] as const),
  );
  const suppliers = new Map(
    (await Supplier.find()).map((supplier) => [supplier.name, supplier._id] as const),
  );

  let movements = 0;
  for (const [index, def] of SEED_PRODUCTS.entries()) {
    const category = categories.get(def.category);
    if (!category) throw new Error(`Seed product ${def.sku}: unknown category ${def.category}`);
    const supplier = def.supplier === null ? null : suppliers.get(def.supplier);
    if (supplier === undefined) throw new Error(`Seed product ${def.sku}: unknown supplier ${def.supplier}`);

    // Half an hour apart, so the default newest-first order is a stable, real ordering.
    const createdAt = new Date(daysAgo(100).getTime() - index * 30 * 60 * 1000);
    const product = await new Product({
      title: def.title,
      sku: def.sku,
      category,
      supplier,
      unit: def.unit,
      costPrice: def.costPrice,
      salePrice: def.salePrice,
      imageUrl: def.withImage ? `https://picsum.photos/seed/${def.sku}/200` : undefined,
      createdBy: author,
      createdAt,
      updatedAt: createdAt,
    }).save({ timestamps: false });

    if (def.openingQuantity > 0) {
      await recordMovement({
        productId: product._id,
        type: "RECEIVE",
        quantity: def.openingQuantity,
        note: "Opening balance",
        userId: author,
        occurredAt: daysAgo(95),
      });
      movements += 1;
    }
  }

  const noSupplier = SEED_PRODUCTS.filter((def) => def.supplier === null).length;
  const noStock = SEED_PRODUCTS.filter((def) => def.openingQuantity === 0).length;
  console.log(
    `Seeded ${SEED_PRODUCTS.length} products (${noSupplier} unassigned, ${noStock} out of stock) and ${movements} opening balances.`,
  );
}

const SEED_MOVEMENT_COUNT = 400;
const SEED_MOVEMENT_DAYS = 90;
const SEED_MOVEMENT_RNG_SEED = 20260921;

/**
 * ~400 movements over the last 90 days, on top of the opening balances, all through
 * `recordMovement()`. Authors are the ACTIVE seeded accounts. The plan is made in chronological
 * order against a running balance, so it never asks for stock the shelf doesn't have.
 */
async function seedMovements(): Promise<void> {
  const [products, users] = await Promise.all([
    Product.find({ archivedAt: null }).select("quantity").lean(),
    User.find({ email: { $in: SEED_USERS.map((u) => u.email) }, status: "ACTIVE" })
      .select("role")
      .lean(),
  ]);

  const plan = planMovements({
    products: products.map((p) => ({ id: p._id.toString(), onHand: p.quantity })),
    authors: users.map((u) => ({ id: u._id.toString(), role: u.role })),
    count: SEED_MOVEMENT_COUNT,
    days: SEED_MOVEMENT_DAYS,
    now: new Date(),
    rng: createRng(SEED_MOVEMENT_RNG_SEED),
  });

  for (const movement of plan) {
    await recordMovement({
      productId: movement.productId,
      type: movement.type,
      quantity: movement.quantity,
      reason: movement.reason,
      note: movement.note,
      userId: movement.authorId,
      occurredAt: movement.occurredAt,
    });
  }
  console.log(`Seeded ${plan.length} movements across ${users.length} active users.`);
}

/**
 * Last, because an archived product accepts no movements, and stamped "now" so nothing on the
 * ledger post-dates the archive. A direct write, like the other seeded
 * documents: archiving is product state, not a ledger entry, and `archivedBy` is the seeded admin.
 */
async function seedArchive(admin: mongoose.Types.ObjectId): Promise<void> {
  const products = await Product.find({ archivedAt: null }).sort({ createdAt: -1 }).select("quantity supplier").lean();
  const plan = planArchive(
    products.map((p) => ({ id: p._id.toString(), quantity: p.quantity, supplier: p.supplier?.toString() ?? null })),
  );
  if (plan.sellOut && plan.sellOut.quantity > 0) {
    await recordMovement({
      productId: plan.sellOut.id,
      type: "SHIP",
      quantity: plan.sellOut.quantity,
      note: "Sold out before archiving",
      userId: admin,
    });
  }
  await Product.updateMany({ _id: { $in: plan.archive } }, { $set: { archivedAt: new Date(), archivedBy: admin } });
  console.log(`Archived ${plan.archive.length} products.`);
}

/** The single Settings document, at the PRD defaults and attributed to the seeded admin. */
async function seedSettings(admin: mongoose.Types.ObjectId): Promise<void> {
  await Settings.deleteMany({});
  await Settings.create({ _id: SETTINGS_ID, ...DEFAULT_SETTINGS, updatedBy: admin });
  console.log(
    `Seeded settings — lowStockThreshold=${DEFAULT_SETTINGS.lowStockThreshold}, currency=${DEFAULT_SETTINGS.currency}.`,
  );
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
  await seedProducts(admin._id);
  await seedMovements();
  await seedArchive(admin._id);
  await seedSettings(admin._id);

  await mongoose.disconnect();
}

run().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
