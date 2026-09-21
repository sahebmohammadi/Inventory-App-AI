import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import { can, categorySchemas, supplierSchemas } from "@inventory/shared";
import type { Category, ErrorCode, Supplier } from "@inventory/shared";
import type { ZodType } from "zod";

import { errorBody, mockCurrentUser } from "./handlers";

/**
 * `/categories` and `/suppliers`, shaped by the /shared contract: search, sort, pagination with
 * `meta`, case- and space-insensitive uniqueness, `null` clearing a field, and the in-use delete
 * guard. Product counts are set by fixtures or `seedMockCategories` / `seedMockSuppliers`, since
 * products don't exist yet.
 */

type CatalogRecord = { _id: string; createdAt: string; updatedAt: string } & Record<string, unknown>;

interface CatalogStore {
  records: CatalogRecord[];
  productCounts: Map<string, number>;
}

interface CatalogKind {
  path: string;
  nameField: "title" | "name";
  searchFields: string[];
  schemas: { query: ZodType; create: ZodType; update: ZodType };
  duplicateCode: ErrorCode;
  inUseCode: ErrorCode;
  label: string;
}

const CATEGORY_KIND: CatalogKind = {
  path: "*/api/categories",
  nameField: "title",
  searchFields: ["title", "description"],
  schemas: {
    query: categorySchemas.categoryQuerySchema,
    create: categorySchemas.categoryCreateSchema,
    update: categorySchemas.categoryUpdateSchema,
  },
  duplicateCode: "DUPLICATE_CATEGORY_TITLE",
  inUseCode: "CATEGORY_IN_USE",
  label: "category",
};

const SUPPLIER_KIND: CatalogKind = {
  path: "*/api/suppliers",
  nameField: "name",
  searchFields: ["name", "contactPerson", "email"],
  schemas: {
    query: supplierSchemas.supplierQuerySchema,
    create: supplierSchemas.supplierCreateSchema,
    update: supplierSchemas.supplierUpdateSchema,
  },
  duplicateCode: "DUPLICATE_SUPPLIER_NAME",
  inUseCode: "SUPPLIER_IN_USE",
  label: "supplier",
};

let nextCatalogId = 1;

/** A valid 24-hex ObjectId for the nth mock record of `label`, so ids pass the contract's `objectIdSchema`. */
export function mockObjectId(label: "category" | "supplier" | "product" | "movement", n: number): string {
  const prefix = { category: "c", supplier: "5", product: "b", movement: "d" }[label];
  return prefix.repeat(12) + n.toString(16).padStart(12, "0");
}
const stores = new Map<CatalogKind, CatalogStore>();

function nameKey(value: unknown): string {
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

function storeFor(kind: CatalogKind): CatalogStore {
  let store = stores.get(kind);
  if (!store) {
    store = { records: [], productCounts: new Map() };
    stores.set(kind, store);
  }
  return store;
}

type Seed<T> = Omit<T, "_id" | "createdAt" | "updatedAt"> & { productCount?: number };

function seed<T>(kind: CatalogKind, items: Seed<T>[]): T[] {
  const store: CatalogStore = { records: [], productCounts: new Map() };
  stores.set(kind, store);
  const start = Date.UTC(2026, 0, 1);
  return items.map(({ productCount, ...fields }, index) => {
    const at = new Date(start + index * 60_000).toISOString();
    const record: CatalogRecord = { ...fields, _id: mockObjectId(kind.label as "category" | "supplier", nextCatalogId++), createdAt: at, updatedAt: at };
    store.records.push(record);
    if (productCount) store.productCounts.set(record._id, productCount);
    return record as unknown as T;
  });
}

/** Test seam: replaces every category, oldest first; `productCount` stands in for products. */
export function seedMockCategories(items: Seed<Category>[]): Category[] {
  return seed<Category>(CATEGORY_KIND, items);
}

/** Test seam: replaces every supplier, oldest first; `productCount` stands in for products. */
export function seedMockSuppliers(items: Seed<Supplier>[]): Supplier[] {
  return seed<Supplier>(SUPPLIER_KIND, items);
}

/** Lets the product mocks resolve a category or supplier id to its display name. */
export function mockCatalogName(kind: "category" | "supplier", id: string): string | undefined {
  const source = kind === "category" ? CATEGORY_KIND : SUPPLIER_KIND;
  const record = storeFor(source).records.find((candidate) => candidate._id === id);
  return record ? String(record[source.nameField]) : undefined;
}

function validationError(error: { flatten: () => unknown }) {
  return HttpResponse.json(errorBody("VALIDATION_ERROR", "Validation failed", error.flatten() as Record<string, unknown>), {
    status: 400,
  });
}

function withoutNulls(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null));
}

function catalogHandlers(kind: CatalogKind): HttpHandler[] {
  const unauthorized = () =>
    HttpResponse.json(errorBody("UNAUTHORIZED", "Authentication required"), { status: 401 });
  const notFound = () =>
    HttpResponse.json(errorBody("NOT_FOUND", `The ${kind.label} was not found`), { status: 404 });
  const forbidden = () =>
    HttpResponse.json(errorBody("FORBIDDEN", "You don't have permission to do that"), { status: 403 });
  const duplicate = () =>
    HttpResponse.json(errorBody(kind.duplicateCode, `That ${kind.label} already exists`), { status: 409 });
  const isDuplicate = (name: unknown, exceptId?: string) =>
    storeFor(kind).records.some((record) => record._id !== exceptId && nameKey(record[kind.nameField]) === nameKey(name));

  return [
    http.get(kind.path, ({ request }) => {
      if (!mockCurrentUser()) return unauthorized();
      const parsed = kind.schemas.query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!parsed.success) return validationError(parsed.error);
      const { page, limit, search, sort, order } = parsed.data as {
        page: number;
        limit: number;
        search?: string;
        sort: string;
        order: "asc" | "desc";
      };
      const store = storeFor(kind);
      const term = search?.toLowerCase();
      const direction = order === "asc" ? 1 : -1;
      const matching = store.records
        .filter((record) => !term || kind.searchFields.some((field) => String(record[field] ?? "").toLowerCase().includes(term)))
        .sort((a, b) => {
          const key = (record: CatalogRecord) => (sort === "createdAt" ? record.createdAt : nameKey(record[kind.nameField]));
          return (key(a).localeCompare(key(b)) || a._id.localeCompare(b._id)) * direction;
        });
      const items = matching
        .slice((page - 1) * limit, page * limit)
        .map((record) => ({ ...record, productCount: store.productCounts.get(record._id) ?? 0 }));
      return HttpResponse.json({
        data: items,
        meta: { page, limit, total: matching.length, totalPages: Math.ceil(matching.length / limit) },
      });
    }),

    http.post(kind.path, async ({ request }) => {
      const user = mockCurrentUser();
      if (!user) return unauthorized();
      if (!can(user.role, "catalog:edit")) return forbidden();
      const parsed = kind.schemas.create.safeParse(await request.json());
      if (!parsed.success) return validationError(parsed.error);
      const input = parsed.data as Record<string, unknown>;
      if (isDuplicate(input[kind.nameField])) return duplicate();
      const now = new Date().toISOString();
      const record: CatalogRecord = { ...withoutNulls(input), _id: mockObjectId(kind.label as "category" | "supplier", nextCatalogId++), createdAt: now, updatedAt: now };
      storeFor(kind).records.push(record);
      return HttpResponse.json({ data: record }, { status: 201 });
    }),

    http.patch(`${kind.path}/:id`, async ({ request, params }) => {
      const user = mockCurrentUser();
      if (!user) return unauthorized();
      if (!can(user.role, "catalog:edit")) return forbidden();
      const store = storeFor(kind);
      const index = store.records.findIndex((record) => record._id === params.id);
      const existing = store.records[index];
      if (!existing) return notFound();
      const parsed = kind.schemas.update.safeParse(await request.json());
      if (!parsed.success) return validationError(parsed.error);
      const patch = parsed.data as Record<string, unknown>;
      if (patch[kind.nameField] !== undefined && isDuplicate(patch[kind.nameField], existing._id)) return duplicate();
      const merged = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      const updated = withoutNulls(merged) as CatalogRecord;
      store.records[index] = updated;
      return HttpResponse.json({ data: updated });
    }),

    http.delete(`${kind.path}/:id`, ({ params }) => {
      const user = mockCurrentUser();
      if (!user) return unauthorized();
      if (!can(user.role, "catalog:delete")) return forbidden();
      const store = storeFor(kind);
      const index = store.records.findIndex((record) => record._id === params.id);
      if (index === -1) return notFound();
      const productCount = store.productCounts.get(String(params.id)) ?? 0;
      if (productCount > 0) {
        return HttpResponse.json(errorBody(kind.inUseCode, `This ${kind.label} is used by products`, { productCount }), {
          status: 409,
        });
      }
      store.records.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

export const catalogMockHandlers: HttpHandler[] = [...catalogHandlers(CATEGORY_KIND), ...catalogHandlers(SUPPLIER_KIND)];

/** Restores the development fixtures; runs between tests alongside `resetMockState`. */
export function resetMockCatalog(): void {
  nextCatalogId = 1;
  seedMockCategories([
    { title: "Beverages", description: "Soft drinks, juices, water, coffee and tea.", productCount: 12 },
    { title: "Snacks", description: "Crisps, nuts, biscuits and confectionery.", productCount: 9 },
    { title: "Dairy", description: "Milk, cheese, yoghurt and butter.", productCount: 7 },
    { title: "Bakery", description: "Bread, rolls and pastries, delivered daily." },
    { title: "Household", description: "Cleaning supplies, paper goods and bin bags.", productCount: 4 },
    { title: "Personal Care", productCount: 3 },
  ]);
  seedMockSuppliers([
    {
      name: "Northwind Traders",
      contactPerson: "Laura Callahan",
      phone: "+1 206 555 0147",
      telegram: "@northwind_orders",
      email: "orders@northwind.example",
      address: "722 Moss Bay Blvd, Kirkland, WA 98033",
      notes: "Weekly delivery on Tuesdays.",
      productCount: 14,
    },
    { name: "Blue Ridge Dairy Co.", contactPerson: "Marcus Webb", email: "sales@blueridgedairy.example", productCount: 6 },
    { name: "Harbor Wholesale", phone: "+1 415 555 0138" },
  ]);
}

resetMockCatalog();
