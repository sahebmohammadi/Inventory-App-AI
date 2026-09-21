import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Category } from "../src/models/category.model.js";
import { Product } from "../src/models/product.model.js";
import { StockMovement } from "../src/models/stockMovement.model.js";
import { User } from "../src/models/user.model.js";
import { recordMovement } from "../src/services/stock.service.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { createProduct, driftQuantity } from "./helpers/catalog.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await Promise.all([
    Product.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
    StockMovement.collection.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("GET /api/admin/reconcile", () => {
  it("rejects a Guest and a Staff account", async () => {
    const staff = await createAccount({ role: "STAFF" });

    expect((await request(app).get("/api/admin/reconcile")).status).toBe(401);
    const res = await withSession(request(app).get("/api/admin/reconcile"), sessionFor(staff));
    expect(res.status).toBe(403);
  });

  it("reports drift to an admin and repairs it only with ?fix=true", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const product = await createProduct(admin._id);
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 8, userId: admin._id });
    await driftQuantity(product._id, 1);
    const session = sessionFor(admin);

    const report = await withSession(request(app).get("/api/admin/reconcile"), session);
    expect(report.status).toBe(200);
    expect(report.body.data).toMatchObject({ checked: 1, mismatches: [{ quantity: 1, ledgerSum: 8 }] });
    expect(report.body.data.fixed).toBeUndefined();

    const fixed = await withSession(request(app).get("/api/admin/reconcile?fix=true"), session);
    expect(fixed.body.data.fixed).toBe(1);
    expect((await Product.findById(product._id))?.quantity).toBe(8);
  });

  it("rejects a fix value that isn't true or false", async () => {
    const admin = await createAccount({ role: "ADMIN" });

    const res = await withSession(request(app).get("/api/admin/reconcile?fix=1"), sessionFor(admin));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
