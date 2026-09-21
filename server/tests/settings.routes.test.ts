import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { Settings } from "../src/models/settings.model.js";
import { User, type UserDoc } from "../src/models/user.model.js";
import { getLowStockThreshold } from "../src/services/lowStockThreshold.js";
import { createAccount, sessionFor, withSession } from "./helpers/accounts.js";

const app = createApp();

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await Promise.all([User.deleteMany({}), Settings.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

const as = (actor: UserDoc) => ({
  get: () => withSession(request(app).get("/api/settings"), sessionFor(actor)),
  patch: (body: object) => withSession(request(app).patch("/api/settings").send(body), sessionFor(actor)),
});

describe("GET /settings", () => {
  it("creates the PRD defaults on first read, with no author", async () => {
    const staff = await createAccount();

    const res = await as(staff).get();

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ lowStockThreshold: 10, currency: "USD", updatedBy: null });
    expect(typeof res.body.data.updatedAt).toBe("string");
    expect(await Settings.countDocuments()).toBe(1);
  });

  it("never creates a second document", async () => {
    const staff = await createAccount();

    await Promise.all([as(staff).get(), as(staff).get(), as(staff).get()]);

    expect(await Settings.countDocuments()).toBe(1);
  });
});

describe("PATCH /settings", () => {
  it("saves the change and records who made it", async () => {
    const admin = await createAccount({ role: "ADMIN", displayName: "Ada Admin" });

    const res = await as(admin).patch({ lowStockThreshold: 5, currency: "eur" });

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({
      lowStockThreshold: 5,
      currency: "EUR",
      updatedBy: { _id: admin._id.toString(), displayName: "Ada Admin" },
    });
    const reread = await as(admin).get();
    expect(reread.body.data).toMatchObject({ lowStockThreshold: 5, currency: "EUR" });
  });

  it("fills the other field with its default when saved before any read", async () => {
    const admin = await createAccount({ role: "ADMIN" });

    const res = await as(admin).patch({ currency: "JPY" });

    expect(res.body.data).toMatchObject({ lowStockThreshold: 10, currency: "JPY" });
  });

  it("changes only the field it is given", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    await as(admin).patch({ currency: "GBP" });

    const res = await as(admin).patch({ lowStockThreshold: 0 });

    expect(res.body.data).toMatchObject({ lowStockThreshold: 0, currency: "GBP" });
  });

  it.each([
    ["an empty body", {}],
    ["an unsupported currency", { currency: "ABC" }],
    ["a negative threshold", { lowStockThreshold: -1 }],
    ["a fractional threshold", { lowStockThreshold: 2.5 }],
  ])("rejects %s", async (_label, body) => {
    const admin = await createAccount({ role: "ADMIN" });

    const res = await as(admin).patch(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("is refused to staff", async () => {
    const staff = await createAccount();

    const res = await as(staff).patch({ lowStockThreshold: 3 });

    expect(res.status).toBe(403);
    expect(await Settings.countDocuments()).toBe(0);
  });
});

describe("low-stock threshold", () => {
  it("is read live from Settings", async () => {
    const admin = await createAccount({ role: "ADMIN" });
    expect(await getLowStockThreshold()).toBe(10);

    await as(admin).patch({ lowStockThreshold: 3 });

    expect(await getLowStockThreshold()).toBe(3);
  });
});
