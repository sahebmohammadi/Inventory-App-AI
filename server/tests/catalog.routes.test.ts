import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Category } from "../src/models/category.model.js";
import { Supplier } from "../src/models/supplier.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";
import { cookieHeader } from "./helpers.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
  await Promise.all([Category.init(), Supplier.init()]);
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    products().deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

/** Raw documents: these tests only need a product's references, not a valid Product. */
let skuCounter = 0;

function products() {
  return mongoose.connection.collection("products");
}

async function insertProduct(fields: {
  category?: mongoose.Types.ObjectId;
  supplier?: mongoose.Types.ObjectId | null;
  archivedAt?: Date | null;
}) {
  skuCounter += 1;
  await products().insertOne({
    title: "Some product",
    sku: `RAW-${skuCounter}`,
    category: fields.category ?? new mongoose.Types.ObjectId(),
    supplier: fields.supplier ?? null,
    archivedAt: fields.archivedAt ?? null,
  });
}

const as = (actor: UserDoc) => ({
  get: (url: string) => withSession(request(app).get(`/api${url}`), sessionFor(actor)),
  post: (url: string, body: object) =>
    withSession(request(app).post(`/api${url}`).send(body), sessionFor(actor)),
  patch: (url: string, body: object) =>
    withSession(request(app).patch(`/api${url}`).send(body), sessionFor(actor)),
  delete: (url: string) => withSession(request(app).delete(`/api${url}`), sessionFor(actor)),
});

describe("categories", () => {
  it("creates, lists, updates and deletes a category", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });

    const created = await as(staff).post("/categories", {
      title: "  Snacks ",
      description: "Crisps and nuts",
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.data).toMatchObject({ title: "Snacks", description: "Crisps and nuts" });
    expect(created.body.data).not.toHaveProperty("titleKey");
    const id: string = created.body.data._id;

    const list = await as(staff).get("/categories");
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([expect.objectContaining({ _id: id, productCount: 0 })]);
    expect(list.body.meta).toEqual({ page: 1, limit: 12, total: 1, totalPages: 1 });

    const updated = await as(staff).patch(`/categories/${id}`, { title: "Snacks & Nuts" });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ title: "Snacks & Nuts", description: "Crisps and nuts" });

    const removed = await as(admin).delete(`/categories/${id}`);
    expect(removed.status).toBe(204);
    expect(await Category.countDocuments()).toBe(0);
  });

  it("treats titles differing only by case and spacing as duplicates", async () => {
    const staff = await createAccount();
    await as(staff).post("/categories", { title: "Snack Foods" });

    const duplicate = await as(staff).post("/categories", { title: "  snack   FOODS " });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_CATEGORY_TITLE");
  });

  it("rejects renaming onto another category's title", async () => {
    const staff = await createAccount();
    await as(staff).post("/categories", { title: "Beverages" });
    const other = await as(staff).post("/categories", { title: "Bakery" });

    const res = await as(staff).patch(`/categories/${other.body.data._id}`, { title: "beverages" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_CATEGORY_TITLE");
  });

  it("clears the description when PATCHed with null", async () => {
    const staff = await createAccount();
    const created = await as(staff).post("/categories", { title: "Dairy", description: "Milk" });

    const res = await as(staff).patch(`/categories/${created.body.data._id}`, { description: null });

    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty("description");
  });

  it("returns 404 for an unknown or malformed id", async () => {
    const staff = await createAccount();
    const unknown = await as(staff).patch(`/categories/${new mongoose.Types.ObjectId().toString()}`, {
      title: "Whatever",
    });
    const malformed = await as(staff).patch("/categories/not-an-id", { title: "Whatever" });

    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(404);
  });

  describe("listing", () => {
    async function seedTitles(actor: UserDoc, titles: string[]) {
      for (const title of titles) {
        const res = await as(actor).post("/categories", { title });
        expect(res.status).toBe(201);
      }
    }

    it("defaults to newest first, 12 per page", async () => {
      const staff = await createAccount();
      await seedTitles(
        staff,
        Array.from({ length: 13 }, (_, i) => `Category ${String(i).padStart(2, "0")}`),
      );

      const first = await as(staff).get("/categories");
      const second = await as(staff).get("/categories?page=2");

      expect(first.body.data).toHaveLength(12);
      expect(first.body.data[0].title).toBe("Category 12");
      expect(first.body.meta).toEqual({ page: 1, limit: 12, total: 13, totalPages: 2 });
      expect(second.body.data.map((c: { title: string }) => c.title)).toEqual(["Category 00"]);
    });

    it("sorts by title case-insensitively", async () => {
      const staff = await createAccount();
      await seedTitles(staff, ["banana", "Apple", "cherry"]);

      const asc = await as(staff).get("/categories?sort=title&order=asc");
      const desc = await as(staff).get("/categories?sort=title&order=desc");

      expect(asc.body.data.map((c: { title: string }) => c.title)).toEqual(["Apple", "banana", "cherry"]);
      expect(desc.body.data.map((c: { title: string }) => c.title)).toEqual(["cherry", "banana", "Apple"]);
    });

    it("searches title and description, treating the term literally", async () => {
      const staff = await createAccount();
      await as(staff).post("/categories", { title: "Frozen", description: "Ice cream (tubs)" });
      await as(staff).post("/categories", { title: "Frozen Veg" });
      await as(staff).post("/categories", { title: "Bakery" });

      const byTitle = await as(staff).get("/categories?search=froz");
      const byDescription = await as(staff).get("/categories?search=CREAM");
      const literal = await as(staff).get(`/categories?search=${encodeURIComponent("(tubs)")}`);

      expect(byTitle.body.meta.total).toBe(2);
      expect(byDescription.body.data.map((c: { title: string }) => c.title)).toEqual(["Frozen"]);
      expect(literal.body.meta.total).toBe(1);
    });

    it("counts every referencing product, archived included", async () => {
      const staff = await createAccount();
      const created = await as(staff).post("/categories", { title: "Tools" });
      const id = new mongoose.Types.ObjectId(created.body.data._id as string);
      await insertProduct({ category: id });
      await insertProduct({ category: id, archivedAt: new Date() });
      await insertProduct({});

      const list = await as(staff).get("/categories");

      expect(list.body.data[0].productCount).toBe(2);
    });

    it("rejects an unknown sort field", async () => {
      const staff = await createAccount();
      const res = await as(staff).get("/categories?sort=productCount");
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("delete guard", () => {
    it("refuses to delete a category an active product uses", async () => {
      const admin = await createAccount({ role: "ADMIN" });
      const created = await as(admin).post("/categories", { title: "Garden" });
      await insertProduct({ category: new mongoose.Types.ObjectId(created.body.data._id as string) });

      const res = await as(admin).delete(`/categories/${created.body.data._id}`);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("CATEGORY_IN_USE");
      expect(res.body.error.details).toEqual({ productCount: 1 });
      expect(await Category.countDocuments()).toBe(1);
    });

    it("refuses to delete a category only an archived product uses", async () => {
      const admin = await createAccount({ role: "ADMIN" });
      const created = await as(admin).post("/categories", { title: "Seasonal" });
      await insertProduct({
        category: new mongoose.Types.ObjectId(created.body.data._id as string),
        archivedAt: new Date(),
      });

      const res = await as(admin).delete(`/categories/${created.body.data._id}`);

      expect(res.status).toBe(409);
      expect(await Category.countDocuments()).toBe(1);
    });
  });

  describe("access", () => {
    it("lets STAFF create and edit but not delete", async () => {
      const staff = await createAccount();
      const created = await as(staff).post("/categories", { title: "Office" });

      const res = await as(staff).delete(`/categories/${created.body.data._id}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
      expect(await Category.countDocuments()).toBe(1);
    });

    it("turns away a Guest", async () => {
      const res = await request(app).get("/api/categories");
      expect(res.status).toBe(401);
    });

    it("requires the CSRF header on writes", async () => {
      const staff = await createAccount();
      const res = await request(app)
        .post("/api/categories")
        .set("Cookie", cookieHeader(sessionFor(staff).cookies))
        .send({ title: "Office" });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("CSRF_FAILED");
    });
  });
});

describe("suppliers", () => {
  const acme = {
    name: "Acme Wholesale",
    contactPerson: "Dana Reyes",
    phone: "+1 555 0100",
    telegram: "@acme_sales",
    email: "Orders@Acme.example",
    address: "12 Dock Road",
    notes: "Delivers Tuesdays",
  };

  it("creates a supplier with contact details and normalizes the email", async () => {
    const staff = await createAccount();

    const res = await as(staff).post("/suppliers", acme);

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({ ...acme, email: "orders@acme.example" });
    expect(res.body.data).not.toHaveProperty("nameKey");
  });

  it("treats names differing only by case and spacing as duplicates", async () => {
    const staff = await createAccount();
    await as(staff).post("/suppliers", { name: "Acme Wholesale" });

    const res = await as(staff).post("/suppliers", { name: "ACME  wholesale" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_SUPPLIER_NAME");
  });

  it("clears optional contact fields with null and leaves absent ones untouched", async () => {
    const staff = await createAccount();
    const created = await as(staff).post("/suppliers", acme);

    const res = await as(staff).patch(`/suppliers/${created.body.data._id}`, {
      email: null,
      telegram: null,
    });

    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty("email");
    expect(res.body.data).not.toHaveProperty("telegram");
    expect(res.body.data.phone).toBe(acme.phone);
  });

  it("refuses to clear the name", async () => {
    const staff = await createAccount();
    const created = await as(staff).post("/suppliers", acme);

    const res = await as(staff).patch(`/suppliers/${created.body.data._id}`, { name: null });

    expect(res.status).toBe(400);
  });

  it("searches name, contact person and email", async () => {
    const staff = await createAccount();
    await as(staff).post("/suppliers", acme);
    await as(staff).post("/suppliers", { name: "Northwind", email: "hello@northwind.example" });

    const byContact = await as(staff).get("/suppliers?search=reyes");
    const byEmail = await as(staff).get("/suppliers?search=northwind.example");

    expect(byContact.body.data.map((s: { name: string }) => s.name)).toEqual(["Acme Wholesale"]);
    expect(byEmail.body.data.map((s: { name: string }) => s.name)).toEqual(["Northwind"]);
  });

  it("sorts by name", async () => {
    const staff = await createAccount();
    await as(staff).post("/suppliers", { name: "zeta Foods" });
    await as(staff).post("/suppliers", { name: "Alpha Supply" });

    const res = await as(staff).get("/suppliers?sort=name&order=asc");

    expect(res.body.data.map((s: { name: string }) => s.name)).toEqual(["Alpha Supply", "zeta Foods"]);
  });

  it("counts referencing products and blocks deleting a supplier in use", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    const created = await as(admin).post("/suppliers", acme);
    const id = new mongoose.Types.ObjectId(created.body.data._id as string);
    await insertProduct({ supplier: id, archivedAt: new Date() });

    const list = await as(admin).get("/suppliers");
    const res = await as(admin).delete(`/suppliers/${created.body.data._id}`);

    expect(list.body.data[0].productCount).toBe(1);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SUPPLIER_IN_USE");
    expect(await Supplier.countDocuments()).toBe(1);
  });

  it("deletes an unused supplier as ADMIN only", async () => {
    const staff = await createAccount();
    const admin = await createAccount({ role: "ADMIN" });
    const created = await as(staff).post("/suppliers", acme);

    const denied = await as(staff).delete(`/suppliers/${created.body.data._id}`);
    const allowed = await as(admin).delete(`/suppliers/${created.body.data._id}`);

    expect(denied.status).toBe(403);
    expect(allowed.status).toBe(204);
    expect(await Supplier.countDocuments()).toBe(0);
  });
});
