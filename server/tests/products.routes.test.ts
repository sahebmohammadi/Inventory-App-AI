import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Category } from "../src/models/category.model.js";
import { Product } from "../src/models/product.model.js";
import { StockMovement } from "../src/models/stockMovement.model.js";
import { Supplier } from "../src/models/supplier.model.js";
import { Settings } from "../src/models/settings.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import * as stock from "../src/services/stock.service.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { createProduct } from "./helpers/catalog.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
  await Promise.all([Category.init(), Supplier.init(), Product.init()]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    StockMovement.collection.deleteMany({}),
    Settings.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

const as = (actor: UserDoc) => ({
  get: (url: string) => withSession(request(app).get(`/api${url}`), sessionFor(actor)),
  post: (url: string, body: object = {}) =>
    withSession(request(app).post(`/api${url}`).send(body), sessionFor(actor)),
  patch: (url: string, body: object) =>
    withSession(request(app).patch(`/api${url}`).send(body), sessionFor(actor)),
});

async function newCategory(title = "Tools") {
  return Category.create({ title, titleKey: title.toLowerCase() });
}

async function newSupplier(name = "Acme") {
  return Supplier.create({ name, nameKey: name.toLowerCase() });
}

describe("POST /products", () => {
  it("creates a product; an opening quantity is exactly one RECEIVE by the creator", async () => {
    const staff = await createAccount();
    const category = await newCategory();

    const res = await as(staff).post("/products", {
      title: "Hammer",
      sku: " ham-1 ",
      category: category._id.toString(),
      costPrice: 4,
      salePrice: 9.5,
      openingQuantity: 25,
    });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      sku: "HAM-1",
      quantity: 25,
      supplier: null,
      category: { title: "Tools" },
    });
    const movements = await StockMovement.find({});
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "RECEIVE", delta: 25 });
    expect(movements[0]?.createdBy.toString()).toBe(staff._id.toString());
  });

  it("writes no movement without an opening quantity", async () => {
    const staff = await createAccount();
    const category = await newCategory();
    const res = await as(staff).post("/products", {
      title: "Saw",
      sku: "SAW-1",
      category: category._id.toString(),
      costPrice: 1,
      salePrice: 2,
      openingQuantity: 0,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.quantity).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
  });

  it("deletes the product again when the opening balance fails", async () => {
    const staff = await createAccount();
    const category = await newCategory();
    vi.spyOn(stock, "recordMovement").mockRejectedValueOnce(new Error("boom"));

    const res = await as(staff).post("/products", {
      title: "Saw",
      sku: "SAW-2",
      category: category._id.toString(),
      costPrice: 1,
      salePrice: 2,
      openingQuantity: 5,
    });

    expect(res.status).toBe(500);
    expect(await Product.countDocuments()).toBe(0);
  });

  it("reports a duplicate SKU as a field-level 409", async () => {
    const staff = await createAccount();
    const existing = await createProduct(staff._id, { sku: "DUP-1" });

    const res = await as(staff).post("/products", {
      title: "Other",
      sku: "dup-1",
      category: existing.category.toString(),
      costPrice: 1,
      salePrice: 2,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_SKU");
    expect(res.body.error.details.fieldErrors.sku).toBeDefined();
  });
});

describe("PATCH /products/:id", () => {
  it("rejects a body carrying quantity and leaves the quantity alone", async () => {
    const staff = await createAccount();
    const product = await createProduct(staff._id);
    await stock.recordMovement({ productId: product._id, type: "RECEIVE", quantity: 4, userId: staff._id });

    const res = await as(staff).patch(`/products/${product._id}`, { quantity: 99 });

    expect(res.status).toBe(400);
    expect((await Product.findById(product._id))?.quantity).toBe(4);
  });

  it("edits fields, clears the image and refuses archived products", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const product = await createProduct(staff._id, { imageUrl: "https://example.com/a.png" });

    const edited = await as(staff).patch(`/products/${product._id}`, { salePrice: 12, imageUrl: null });
    expect(edited.status).toBe(200);
    expect(edited.body.data.salePrice).toBe(12);
    expect(edited.body.data).not.toHaveProperty("imageUrl");

    await as(admin).post(`/products/${product._id}/archive`);
    const frozen = await as(staff).patch(`/products/${product._id}`, { salePrice: 13 });
    expect(frozen.status).toBe(409);
    expect(frozen.body.error.code).toBe("PRODUCT_ARCHIVED");
  });
});

describe("archive and restore", () => {
  it("lets an admin archive (recording who) and restore; staff get 403", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const product = await createProduct(staff._id);

    expect((await as(staff).post(`/products/${product._id}/archive`)).status).toBe(403);

    const archived = await as(admin).post(`/products/${product._id}/archive`);
    expect(archived.status).toBe(200);
    expect(archived.body.data.archivedBy).toEqual({ _id: admin._id.toString(), displayName: admin.displayName });
    expect((await as(staff).get("/products?archived=true")).body.data[0].archivedBy.displayName).toBe(admin.displayName);
    expect((await as(staff).get("/products")).body.data).toHaveLength(0);
    expect((await as(staff).get("/products?archived=true")).body.data).toHaveLength(1);

    const restored = await as(admin).post(`/products/${product._id}/restore`);
    expect(restored.body.data).toMatchObject({ archivedAt: null, archivedBy: null });
  });
});

describe("GET /products", () => {
  it("treats ?archived=false as active only", async () => {
    const staff = await createAccount();
    await createProduct(staff._id);
    await createProduct(staff._id, { archivedAt: new Date() });
    const res = await as(staff).get("/products?archived=false");
    expect(res.body.data).toHaveLength(1);
  });

  it("matches ?supplier=unassigned exactly, and bulk-assign removes rows from it", async () => {
    const staff = await createAccount();
    const supplier = await newSupplier();
    const a = await createProduct(staff._id);
    const b = await createProduct(staff._id, { supplier: supplier._id });
    const c = await createProduct(staff._id);

    const before = await as(staff).get("/products?supplier=unassigned");
    expect(before.body.data.map((p: { _id: string }) => p._id).sort()).toEqual(
      [a._id.toString(), c._id.toString()].sort(),
    );
    expect(b).toBeDefined();

    const bulk = await as(staff).patch("/products/bulk/supplier", {
      productIds: [a._id.toString(), c._id.toString()],
      supplierId: supplier._id.toString(),
    });
    expect(bulk.status, JSON.stringify(bulk.body)).toBe(200);
    expect(bulk.body.data).toEqual({ updated: 2 });
    expect((await as(staff).get("/products?supplier=unassigned")).body.data).toHaveLength(0);
  });

  it("combines category, supplier, low stock and search, sorted and paginated", async () => {
    const staff = await createAccount();
    const category = await newCategory();
    const supplier = await newSupplier();
    const stockFor = async (title: string, sku: string, qty: number, extra = {}) => {
      const p = await createProduct(staff._id, {
        title,
        sku,
        category: category._id,
        supplier: supplier._id,
        ...extra,
      });
      if (qty > 0) await stock.recordMovement({ productId: p._id, type: "RECEIVE", quantity: qty, userId: staff._id });
    };
    await stockFor("Claw Hammer", "H-1", 3);
    await stockFor("Sledge Hammer", "H-2", 8);
    await stockFor("Mallet Hammer", "H-3", 50); // in stock, not low
    await stockFor("Hammer Empty", "H-4", 0); // out of stock
    await stockFor("Wrench", "W-1", 2); // low, but not a hammer

    const base = `/products?category=${category._id}&supplier=${supplier._id}&stockStatus=low_stock&search=hammer&sort=quantity&order=desc&limit=1`;
    const page1 = await as(staff).get(`${base}&page=1`);
    const page2 = await as(staff).get(`${base}&page=2`);

    expect(page1.body.meta).toMatchObject({ total: 2, totalPages: 2 });
    expect(page1.body.data.map((p: { sku: string }) => p.sku)).toEqual(["H-2"]);
    expect(page2.body.data.map((p: { sku: string }) => p.sku)).toEqual(["H-1"]);

    const out = await as(staff).get("/products?stockStatus=out_of_stock");
    expect(out.body.data.map((p: { sku: string }) => p.sku)).toEqual(["H-4"]);
  });

  it("classifies low stock by the threshold in Settings", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const category = await newCategory();
    for (const [sku, qty] of [["T-3", 3], ["T-8", 8]] as const) {
      const p = await createProduct(staff._id, { title: sku, sku, category: category._id });
      await stock.recordMovement({ productId: p._id, type: "RECEIVE", quantity: qty, userId: staff._id });
    }
    const skus = async (status: string) =>
      (await as(staff).get(`/products?stockStatus=${status}&sort=quantity&order=asc`)).body.data.map(
        (p: { sku: string }) => p.sku,
      );
    expect(await skus("low_stock")).toEqual(["T-3", "T-8"]);

    await withSession(request(app).patch("/api/settings").send({ lowStockThreshold: 5 }), sessionFor(admin));

    expect(await skus("low_stock")).toEqual(["T-3"]);
    expect(await skus("in_stock")).toEqual(["T-8"]);
  });
});

describe("PATCH /products/bulk/supplier", () => {
  it("is all or nothing when an id is missing or archived, and null clears", async () => {
    const staff = await createAccount();
    const supplier = await newSupplier();
    const live = await createProduct(staff._id, { supplier: supplier._id });
    const archived = await createProduct(staff._id, { archivedAt: new Date() });

    const withArchived = await as(staff).patch("/products/bulk/supplier", {
      productIds: [live._id.toString(), archived._id.toString()],
      supplierId: null,
    });
    expect(withArchived.status).toBe(409);
    expect((await Product.findById(live._id))?.supplier?.toString()).toBe(supplier._id.toString());

    const withMissing = await as(staff).patch("/products/bulk/supplier", {
      productIds: [live._id.toString(), new mongoose.Types.ObjectId().toString()],
      supplierId: null,
    });
    expect(withMissing.status).toBe(404);

    const cleared = await as(staff).patch("/products/bulk/supplier", {
      productIds: [live._id.toString()],
      supplierId: null,
    });
    expect(cleared.status).toBe(200);
    expect((await Product.findById(live._id))?.supplier).toBeNull();
  });
});
