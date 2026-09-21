import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Category } from "../src/models/category.model.js";
import { Product } from "../src/models/product.model.js";
import { StockMovement } from "../src/models/stockMovement.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { recordMovement } from "../src/services/stock.service.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { createProduct } from "./helpers/catalog.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
  await Promise.all([Category.init(), Product.init()]);
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Product.deleteMany({}),
    StockMovement.collection.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

const as = (actor: UserDoc) => ({
  get: (url: string) => withSession(request(app).get(`/api${url}`), sessionFor(actor)),
  post: (url: string, body: object = {}) =>
    withSession(request(app).post(`/api${url}`).send(body), sessionFor(actor)),
});

describe("POST /movements", () => {
  it("records a RECEIVE attributed to the caller and returns it with the author populated", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);

    const res = await as(staff).post("/movements", {
      productId: product._id.toString(),
      type: "RECEIVE",
      quantity: 5,
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      type: "RECEIVE",
      delta: 5,
      createdBy: { _id: staff._id.toString(), displayName: staff.displayName, role: "STAFF" },
    });
    expect(res.body.data.productRef).toEqual({ _id: product._id.toString(), title: product.title, sku: product.sku });
    expect((await Product.findById(product._id))?.quantity).toBe(5);
  });

  it("returns 409 INSUFFICIENT_STOCK with onHand and leaves the quantity alone", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 4, userId: staff._id });

    const res = await as(staff).post("/movements", {
      productId: product._id.toString(),
      type: "SHIP",
      quantity: 10,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(res.body.error.details.onHand).toBe(4);
    expect((await Product.findById(product._id))?.quantity).toBe(4);
  });

  it("returns 409 PRODUCT_ARCHIVED for an archived product", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    await Product.updateOne({ _id: product._id }, { archivedAt: new Date(), archivedBy: staff._id });

    const res = await as(staff).post("/movements", {
      productId: product._id.toString(),
      type: "RECEIVE",
      quantity: 1,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("PRODUCT_ARCHIVED");
  });

  it("requires a reason for an ADJUSTMENT", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);

    const res = await as(staff).post("/movements", {
      productId: product._id.toString(),
      type: "ADJUSTMENT",
      quantity: 2,
    });

    expect(res.status).toBe(400);
  });
});

describe("GET /products/:id/movements", () => {
  it("lists newest first with the acting user, filtered by type and paged", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const product = await createProduct(staff._id);
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 10, userId: staff._id });
    await recordMovement({ productId: product._id, type: "SHIP", quantity: 3, userId: admin._id });

    const all = await as(staff).get(`/products/${product._id}/movements`);
    expect(all.status).toBe(200);
    expect(all.body.data.map((m: { type: string }) => m.type)).toEqual(["SHIP", "RECEIVE"]);
    expect(all.body.data[0].createdBy.role).toBe("ADMIN");
    expect(all.body.meta.total).toBe(2);

    const ships = await as(staff).get(`/products/${product._id}/movements?type=SHIP&limit=1`);
    expect(ships.body.data).toHaveLength(1);
    expect(ships.body.meta.total).toBe(1);
  });

  it("404s for an unknown product", async () => {
    const staff = await createAccount();
    const res = await as(staff).get(`/products/${new mongoose.Types.ObjectId()}/movements`);
    expect(res.status).toBe(404);
  });
});

describe("GET /movements", () => {
  it("filters by user", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const product = await createProduct(staff._id);
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 10, userId: staff._id });
    await recordMovement({ productId: product._id, type: "SHIP", quantity: 3, userId: admin._id });

    const res = await as(staff).get(`/movements?user=${admin._id}`);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].createdBy._id).toBe(admin._id.toString());
    expect(res.body.data[0].productRef).toMatchObject({ _id: product._id.toString(), sku: product.sku });
  });

  it("puts totals for the whole filter in meta, not just the page", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 4, salePrice: 10 });
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 10, userId: staff._id });
    await recordMovement({ productId: product._id, type: "SHIP", quantity: 3, userId: staff._id });
    await recordMovement({ productId: product._id, type: "ADJUSTMENT", quantity: 2, reason: "found two", userId: staff._id });
    await recordMovement({ productId: product._id, type: "ADJUSTMENT", quantity: -1, reason: "broke one", userId: staff._id });

    const res = await as(staff).get("/movements?limit=1");

    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(4);
    expect(res.body.meta.totals).toEqual({ unitsIn: 12, unitsOut: 4, inboundValue: 40, income: 30 });

    const shipsOnly = await as(staff).get("/movements?type=SHIP");
    expect(shipsOnly.body.meta.totals).toEqual({ unitsIn: 0, unitsOut: 3, inboundValue: 0, income: 30 });
  });

  it("returns zero totals when nothing matches", async () => {
    const staff = await createAccount();
    const res = await as(staff).get("/movements");
    expect(res.body.meta.totals).toEqual({ unitsIn: 0, unitsOut: 0, inboundValue: 0, income: 0 });
  });

  it("totals respect the product, user and date filters", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const a = await createProduct(staff._id);
    const b = await createProduct(staff._id);
    await recordMovement({ productId: a._id, type: "RECEIVE", quantity: 5, userId: staff._id });
    await recordMovement({ productId: b._id, type: "RECEIVE", quantity: 7, userId: admin._id });

    expect((await as(staff).get(`/movements?product=${a._id}`)).body.meta.totals.unitsIn).toBe(5);
    expect((await as(staff).get(`/movements?user=${admin._id}`)).body.meta.totals.unitsIn).toBe(7);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect((await as(staff).get(`/movements?from=${future}`)).body.meta.totals.unitsIn).toBe(0);
  });

  it("gives each row a value from its own snapshots, unaffected by later price edits", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id, { costPrice: 4, salePrice: 10 });
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 10, userId: staff._id });
    await recordMovement({ productId: product._id, type: "SHIP", quantity: 3, userId: staff._id });
    await recordMovement({ productId: product._id, type: "ADJUSTMENT", quantity: -2, reason: "damaged", userId: staff._id });
    await Product.updateOne({ _id: product._id }, { costPrice: 99, salePrice: 99 });

    const res = await as(staff).get("/movements");

    const valueByType = Object.fromEntries(
      res.body.data.map((m: { type: string; value: number }) => [m.type, m.value]),
    );
    expect(valueByType).toEqual({ RECEIVE: 40, SHIP: 30, ADJUSTMENT: -8 });
  });
});

describe("GET /movements/authors", () => {
  it("lists only people who wrote a movement, by name, for staff too", async () => {
    const staff = await createAccount({ displayName: "Bea" });
    const admin = await createAccount({ role: "ADMIN", displayName: "Al" });
    await createAccount({ displayName: "Idle" });
    const product = await createProduct(staff._id);
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 5, userId: staff._id });
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 5, userId: admin._id });
    await recordMovement({ productId: product._id, type: "RECEIVE", quantity: 5, userId: admin._id });

    const res = await as(staff).get("/movements/authors");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { _id: admin._id.toString(), displayName: "Al" },
      { _id: staff._id.toString(), displayName: "Bea" },
    ]);
  });

  it("requires a session", async () => {
    expect((await request(app).get("/api/movements/authors")).status).toBe(401);
  });
});
