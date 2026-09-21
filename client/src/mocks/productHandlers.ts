import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import { can, movementSchemas, productSchemas } from "@inventory/shared";
import type { MovementEntity, ProductListItem } from "@inventory/shared";

import { mockCatalogName, mockObjectId } from "./catalogHandlers";
import { errorBody, mockCurrentUser } from "./handlers";
import { mockLowStockThreshold } from "./settingsHandlers";

/**
 * `/products`, shaped by the /shared contract: filters, single-column sort, pagination with
 * `meta`, a strict PATCH, archive, and all-or-nothing bulk supplier assignment. Quantity is
 * whatever a fixture seeds. Movements posted to `/movements` move it and are kept, newest first,
 * for `/products/:id/movements`.
 */

let products: ProductListItem[] = [];
let nextProductId = 1;
let movements: MovementEntity[] = [];
let nextMovementId = 1;

type Seed = Partial<Omit<ProductListItem, "category" | "supplier">> & {
  title: string;
  category?: string;
  supplier?: string | null;
};

function resolved(categoryId: string, supplierId: string | null | undefined) {
  return {
    category: { _id: categoryId, title: mockCatalogName("category", categoryId) ?? "Unknown" },
    supplier: supplierId ? { _id: supplierId, name: mockCatalogName("supplier", supplierId) ?? "Unknown" } : null,
  };
}

/** Test seam: replaces every product. Category defaults to the first mock category, supplier to none. */
export function seedMockProducts(items: Seed[]): ProductListItem[] {
  const start = Date.UTC(2026, 0, 1);
  products = items.map(({ category, supplier, ...fields }, index) => {
    const at = new Date(start + index * 60_000).toISOString();
    return {
      _id: mockObjectId("product", nextProductId++),
      sku: `SKU-${index + 1}`,
      unit: "PCS",
      costPrice: 4,
      salePrice: 10,
      quantity: 0,
      archivedAt: null,
      archivedBy: null,
      createdBy: "user-1",
      createdAt: at,
      updatedAt: at,
      ...fields,
      ...resolved(category ?? mockObjectId("category", 1), supplier),
    };
  });
  return products;
}

export function resetMockProducts(): void {
  nextProductId = 1;
  products = [];
  movements = [];
  nextMovementId = 1;
}

interface SeedMovement {
  productId: string;
  type: MovementEntity["type"];
  delta: number;
  quantityAfter?: number;
  unitCost?: number;
  unitPrice?: number;
  reason?: string;
  note?: string;
  by?: { _id: string; displayName: string };
  createdAt?: string;
}

/** What a movement moved in money, from its own snapshots — the same rule as the server's. */
function valueOf(movement: Pick<MovementEntity, "type" | "delta" | "unitCost" | "unitPrice">): number {
  return Math.round((movement.type === "SHIP" ? Math.abs(movement.delta) * movement.unitPrice : movement.delta * movement.unitCost) * 100) / 100;
}

function productRefOf(productId: string): MovementEntity["productRef"] {
  const product = products.find((p) => p._id === productId);
  return { _id: productId, title: product?.title ?? "Unknown", sku: product?.sku ?? "?" };
}

/** Test seam: replaces the ledger with these movements, oldest first. Products must be seeded first. */
export function seedMockMovements(items: SeedMovement[]): MovementEntity[] {
  movements = items.map((item, index) => {
    const product = products.find((p) => p._id === item.productId);
    const unitCost = item.unitCost ?? product?.costPrice ?? 4;
    const unitPrice = item.unitPrice ?? product?.salePrice ?? 10;
    const by = item.by ?? { _id: "user-1", displayName: "Seed User" };
    const entity: MovementEntity = {
      _id: mockObjectId("movement", nextMovementId++),
      product: item.productId,
      productRef: productRefOf(item.productId),
      type: item.type,
      delta: item.delta,
      quantityAfter: item.quantityAfter ?? Math.max(item.delta, 0),
      ...(item.reason ? { reason: item.reason } : {}),
      ...(item.note ? { note: item.note } : {}),
      unitCost,
      unitPrice,
      value: 0,
      createdBy: { ...by, email: `${by.displayName.toLowerCase().replace(/\s+/g, ".")}@example.com`, role: "STAFF" },
      createdAt: item.createdAt ?? new Date(Date.UTC(2026, 5, 1) + index * 60_000).toISOString(),
    };
    return { ...entity, value: valueOf(entity) };
  });
  return movements;
}

/** The products the mock holds, archived ones included. */
export function mockProducts(): readonly ProductListItem[] {
  return products;
}

/** Test seam: the movements the mock has recorded, oldest first. */
export function mockMovements(): readonly MovementEntity[] {
  return movements;
}

const failure = (code: Parameters<typeof errorBody>[0], message: string, status: number) =>
  HttpResponse.json(errorBody(code, message), { status });

function stockMatches(quantity: number, status: string | undefined): boolean {
  if (status === "out_of_stock") return quantity === 0;
  if (status === "low_stock") return quantity > 0 && quantity <= mockLowStockThreshold();
  if (status === "in_stock") return quantity > mockLowStockThreshold();
  return true;
}

export const productMockHandlers: HttpHandler[] = [
  http.get("*/api/products", ({ request }) => {
    if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
    const parsed = productSchemas.productQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) {
      return HttpResponse.json(errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten() as Record<string, unknown>), {
        status: 400,
      });
    }
    const q = parsed.data;
    const term = q.search?.toLowerCase();
    const direction = q.order === "asc" ? 1 : -1;
    const matching = products
      .filter((p) => (q.archived === "true") === (p.archivedAt !== null))
      .filter((p) => !q.category || p.category._id === q.category)
      .filter((p) => q.supplier === undefined || (q.supplier === "unassigned" ? p.supplier === null : p.supplier?._id === q.supplier))
      .filter((p) => stockMatches(p.quantity, q.stockStatus))
      .filter((p) => !term || p.title.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term))
      .sort((a, b) => {
        const av = a[q.sort];
        const bv = b[q.sort];
        const order = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
        return (order || a._id.localeCompare(b._id)) * direction;
      });
    return HttpResponse.json({
      data: matching.slice((q.page - 1) * q.limit, q.page * q.limit),
      meta: { page: q.page, limit: q.limit, total: matching.length, totalPages: Math.ceil(matching.length / q.limit) },
    });
  }),

  http.post("*/api/products", async ({ request }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "products:edit")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const parsed = productSchemas.productCreateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return HttpResponse.json(errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten() as Record<string, unknown>), {
        status: 400,
      });
    }
    const { openingQuantity, category, supplier, ...fields } = parsed.data;
    if (products.some((p) => p.sku === fields.sku)) return failure("DUPLICATE_SKU", "That SKU already exists", 409);
    const now = new Date().toISOString();
    const product: ProductListItem = {
      ...fields,
      ...resolved(category, supplier),
      _id: mockObjectId("product", nextProductId++),
      quantity: openingQuantity ?? 0,
      archivedAt: null,
      archivedBy: null,
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    };
    products.push(product);
    return HttpResponse.json({ data: product }, { status: 201 });
  }),

  http.patch("*/api/products/bulk/supplier", async ({ request }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "products:edit")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const parsed = productSchemas.bulkSupplierAssignSchema.safeParse(await request.json());
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const targets = parsed.data.productIds.map((id) => products.find((p) => p._id === id));
    if (targets.some((p) => !p)) return failure("NOT_FOUND", "Some products were not found", 404);
    if (targets.some((p) => p?.archivedAt)) return failure("PRODUCT_ARCHIVED", "Some products are archived", 409);
    const supplierId = parsed.data.supplierId;
    for (const target of targets) {
      if (target) target.supplier = resolved("", supplierId).supplier;
    }
    return HttpResponse.json({ data: { updated: targets.length } });
  }),

  http.patch("*/api/products/:id", async ({ request, params }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "products:edit")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const product = products.find((p) => p._id === params.id);
    if (!product) return failure("NOT_FOUND", "Product not found", 404);
    if (product.archivedAt) return failure("PRODUCT_ARCHIVED", "Product is archived", 409);
    const parsed = productSchemas.productUpdateSchema.safeParse(await request.json());
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const { category, supplier, imageUrl, ...fields } = parsed.data;
    if (fields.sku && products.some((p) => p._id !== product._id && p.sku === fields.sku)) {
      return failure("DUPLICATE_SKU", "That SKU already exists", 409);
    }
    Object.assign(product, fields, {
      ...(category ? { category: resolved(category, null).category } : {}),
      ...(supplier !== undefined ? { supplier: resolved("", supplier).supplier } : {}),
      updatedAt: new Date().toISOString(),
    });
    if (imageUrl === null) delete product.imageUrl;
    else if (imageUrl) product.imageUrl = imageUrl;
    return HttpResponse.json({ data: product });
  }),

  http.post("*/api/products/:id/archive", ({ params }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "products:archive")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const product = products.find((p) => p._id === params.id);
    if (!product) return failure("NOT_FOUND", "Product not found", 404);
    product.archivedAt ??= new Date().toISOString();
    product.archivedBy = { _id: user._id, displayName: user.displayName };
    return HttpResponse.json({ data: product });
  }),

  http.post("*/api/products/:id/restore", ({ params }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "products:archive")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const product = products.find((p) => p._id === params.id);
    if (!product) return failure("NOT_FOUND", "Product not found", 404);
    product.archivedAt = null;
    product.archivedBy = null;
    return HttpResponse.json({ data: product });
  }),

  http.get("*/api/products/:id", ({ params }) => {
    if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
    const product = products.find((p) => p._id === params.id);
    return product ? HttpResponse.json({ data: product }) : failure("NOT_FOUND", "Product not found", 404);
  }),

  http.post("*/api/movements", async ({ request }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "movements:record")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const parsed = movementSchemas.movementCreateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return HttpResponse.json(errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten() as Record<string, unknown>), {
        status: 400,
      });
    }
    const { productId, type, quantity, reason, note } = parsed.data;
    const product = products.find((p) => p._id === productId);
    if (!product) return failure("NOT_FOUND", "Product not found", 404);
    if (product.archivedAt) return failure("PRODUCT_ARCHIVED", "Product is archived", 409);
    if ((type === "RECEIVE" || type === "SHIP") && quantity < 0) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const delta = type === "SHIP" ? -quantity : quantity;
    if (product.quantity + delta < 0) {
      return HttpResponse.json(
        errorBody("INSUFFICIENT_STOCK", "Not enough stock on hand", { onHand: product.quantity, requested: -delta }),
        { status: 409 },
      );
    }
    product.quantity += delta;
    const movement: MovementEntity = {
      _id: mockObjectId("movement", nextMovementId++),
      product: product._id,
      productRef: productRefOf(product._id),
      type,
      delta,
      quantityAfter: product.quantity,
      ...(reason ? { reason } : {}),
      ...(note ? { note } : {}),
      unitCost: product.costPrice,
      unitPrice: product.salePrice,
      value: valueOf({ type, delta, unitCost: product.costPrice, unitPrice: product.salePrice }),
      createdBy: { _id: user._id, displayName: user.displayName, email: user.email, role: user.role },
      createdAt: new Date().toISOString(),
    };
    movements.push(movement);
    return HttpResponse.json({ data: movement }, { status: 201 });
  }),

  http.get("*/api/products/:id/movements", ({ request, params }) => {
    if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!products.some((p) => p._id === params.id)) return failure("NOT_FOUND", "Product not found", 404);
    const parsed = productSchemas.productMovementsQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const { type, page, limit } = parsed.data;
    const matching = movements
      .filter((m) => m.product === params.id && (!type || m.type === type))
      .reverse();
    return HttpResponse.json({
      data: matching.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total: matching.length, totalPages: Math.ceil(matching.length / limit) },
    });
  }),

  http.get("*/api/movements/authors", () => {
    if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
    const seen = new Map(movements.map((m) => [m.createdBy._id, m.createdBy.displayName] as const));
    const authors = [...seen].map(([_id, displayName]) => ({ _id, displayName }));
    return HttpResponse.json({ data: authors.sort((a, b) => a.displayName.localeCompare(b.displayName)) });
  }),

  http.get("*/api/movements", ({ request }) => {
    if (!mockCurrentUser()) return failure("UNAUTHORIZED", "Authentication required", 401);
    const parsed = movementSchemas.movementQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return failure("VALIDATION_ERROR", "Validation failed", 400);
    const q = parsed.data;
    const matching = movements
      .filter((m) => !q.product || m.product === q.product)
      .filter((m) => !q.type || m.type === q.type)
      .filter((m) => !q.user || m.createdBy._id === q.user)
      .filter((m) => !q.from || new Date(m.createdAt) >= q.from)
      .filter((m) => !q.to || new Date(m.createdAt) <= q.to)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const sum = (pick: (m: MovementEntity) => number) => matching.reduce((total, m) => total + pick(m), 0);
    const totals = {
      unitsIn: sum((m) => Math.max(m.delta, 0)),
      unitsOut: sum((m) => Math.max(-m.delta, 0)),
      inboundValue: sum((m) => (m.type === "RECEIVE" ? m.value : 0)),
      income: sum((m) => (m.type === "SHIP" ? m.value : 0)),
    };
    return HttpResponse.json({
      data: matching.slice((q.page - 1) * q.limit, q.page * q.limit),
      meta: { page: q.page, limit: q.limit, total: matching.length, totalPages: Math.ceil(matching.length / q.limit), totals },
    });
  }),
];
