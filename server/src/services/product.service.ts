import type {
  BulkSupplierAssignInput,
  PageMeta,
  ProductCreateInput,
  ProductListItem,
  ProductQuery,
  ProductUpdateInput,
} from "@inventory/shared";
import { isValidObjectId, Types, type QueryFilter } from "mongoose";

import { AppError } from "../lib/AppError.js";
import { findPage, searchFilter } from "../lib/listPage.js";
import { isDuplicateKeyError } from "../lib/mongoErrors.js";
import { Category } from "../models/category.model.js";
import { Product, type ProductAttrs, type ProductDoc } from "../models/product.model.js";
import { Supplier } from "../models/supplier.model.js";
import { getLowStockThreshold } from "./lowStockThreshold.js";
import { recordMovement } from "./stock.service.js";

interface Named {
  _id: Types.ObjectId;
  title?: string;
  name?: string;
  displayName?: string;
}

async function populated(doc: ProductDoc): Promise<ProductDoc> {
  return doc.populate([
    { path: "category", select: "title" },
    { path: "supplier", select: "name" },
    { path: "archivedBy", select: "displayName" },
  ]);
}

function toListItem(doc: ProductDoc): ProductListItem {
  const category = doc.category as unknown as Named;
  const supplier = doc.supplier as unknown as Named | null;
  const archivedBy = doc.archivedBy as unknown as Named | null;
  return {
    _id: doc._id.toString(),
    title: doc.title,
    sku: doc.sku,
    category: { _id: category._id.toString(), title: category.title ?? "" },
    supplier: supplier ? { _id: supplier._id.toString(), name: supplier.name ?? "" } : null,
    unit: doc.unit,
    costPrice: doc.costPrice,
    salePrice: doc.salePrice,
    quantity: doc.quantity,
    ...(doc.imageUrl ? { imageUrl: doc.imageUrl } : {}),
    archivedAt: doc.archivedAt?.toISOString() ?? null,
    archivedBy: archivedBy ? { _id: archivedBy._id.toString(), displayName: archivedBy.displayName ?? "" } : null,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function findProduct(id: string): Promise<ProductDoc> {
  const product = isValidObjectId(id) ? await Product.findById(id) : null;
  if (!product) throw new AppError("NOT_FOUND", "Product not found");
  return product;
}

function fieldError(field: string, message: string): AppError {
  return new AppError("VALIDATION_ERROR", "Validation failed", { fieldErrors: { [field]: [message] } });
}

async function assertReferencesExist(refs: {
  category?: string;
  supplier?: string | null;
}): Promise<void> {
  if (refs.category && !(await Category.exists({ _id: refs.category }))) {
    throw fieldError("category", "Category not found");
  }
  if (refs.supplier && !(await Supplier.exists({ _id: refs.supplier }))) {
    throw fieldError("supplier", "Supplier not found");
  }
}

async function stockStatusFilter(status: ProductQuery["stockStatus"]): Promise<QueryFilter<ProductAttrs>> {
  if (!status || status === "all") return {};
  if (status === "out_of_stock") return { quantity: 0 };
  const threshold = await getLowStockThreshold();
  return status === "low_stock"
    ? { quantity: { $gt: 0, $lte: threshold } }
    : { quantity: { $gt: threshold } };
}

/** GET /products */
export async function listProducts(
  query: ProductQuery,
): Promise<{ items: ProductListItem[]; meta: PageMeta }> {
  const supplier =
    query.supplier === undefined
      ? {}
      : { supplier: query.supplier === "unassigned" ? null : query.supplier };
  const filter: QueryFilter<ProductAttrs> = {
    $and: [
      { archivedAt: query.archived === "true" ? { $ne: null } : null },
      query.category ? { category: query.category } : {},
      supplier,
      searchFilter<ProductAttrs>(query.search, ["title", "sku"]),
      await stockStatusFilter(query.stockStatus),
    ],
  };
  const { docs, meta } = await findPage(Product, filter, {
    sortField: query.sort,
    order: query.order,
    page: query.page,
    limit: query.limit,
    // Titles sort like a human reads them, not by byte order.
    ...(query.sort === "title" ? { collation: { locale: "en", strength: 2 } } : {}),
  });
  await Product.populate(docs, [
    { path: "category", select: "title" },
    { path: "supplier", select: "name" },
    { path: "archivedBy", select: "displayName" },
  ]);
  return { items: docs.map(toListItem), meta };
}

/** GET /products/:id — archived products included. */
export async function getProduct(id: string): Promise<ProductListItem> {
  return toListItem(await populated(await findProduct(id)));
}

async function saveProduct(product: ProductDoc): Promise<ProductDoc> {
  try {
    return await product.save();
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError("DUPLICATE_SKU", "A product with this SKU already exists", {
        fieldErrors: { sku: ["This SKU is already in use"] },
      });
    }
    throw err;
  }
}

/**
 * POST /products. An opening quantity is a RECEIVE movement attributed to the creator. If it
 * fails, the brand-new product is deleted again: it has no history to lose.
 */
export async function createProduct(
  input: ProductCreateInput,
  userId: Types.ObjectId,
): Promise<ProductListItem> {
  const { openingQuantity, ...fields } = input;
  await assertReferencesExist(fields);
  const product = await saveProduct(new Product({ ...fields, createdBy: userId }));

  if (openingQuantity) {
    try {
      await recordMovement({ productId: product._id, type: "RECEIVE", quantity: openingQuantity, userId });
    } catch (err) {
      await product.deleteOne();
      throw err;
    }
  }
  return toListItem(await populated(await findProduct(product._id.toString())));
}

/** PATCH /products/:id — never touches quantity; archived products are frozen. */
export async function updateProduct(id: string, patch: ProductUpdateInput): Promise<ProductListItem> {
  const product = await findProduct(id);
  if (product.archivedAt) throw new AppError("PRODUCT_ARCHIVED", "Product is archived");
  await assertReferencesExist(patch);

  const { imageUrl, ...rest } = patch;
  product.set(rest);
  if (imageUrl !== undefined) product.set("imageUrl", imageUrl ?? undefined);
  return toListItem(await populated(await saveProduct(product)));
}

/** POST /products/:id/archive — idempotent; records who archived it. */
export async function archiveProduct(id: string, userId: Types.ObjectId): Promise<ProductListItem> {
  const product = await findProduct(id);
  if (!product.archivedAt) {
    product.archivedAt = new Date();
    product.archivedBy = userId;
    await product.save();
  }
  return toListItem(await populated(product));
}

/** POST /products/:id/restore — idempotent. */
export async function restoreProduct(id: string): Promise<ProductListItem> {
  const product = await findProduct(id);
  if (product.archivedAt) {
    product.archivedAt = null;
    product.archivedBy = null;
    await product.save();
  }
  return toListItem(await populated(product));
}

/**
 * PATCH /products/bulk/supplier — all or nothing: one missing or archived id rejects the
 * whole batch. A null supplier moves every product to Unassigned.
 */
export async function assignSupplier(input: BulkSupplierAssignInput): Promise<{ updated: number }> {
  const ids = [...new Set(input.productIds)];
  await assertReferencesExist({ supplier: input.supplierId });

  const found = await Product.find({ _id: { $in: ids } }).select("archivedAt");
  const foundIds = new Set(found.map((doc) => doc._id.toString()));
  const missing = ids.filter((id) => !foundIds.has(id));
  if (missing.length > 0) throw new AppError("NOT_FOUND", "Some products were not found", { productIds: missing });
  const archived = found.filter((doc) => doc.archivedAt).map((doc) => doc._id.toString());
  if (archived.length > 0) throw new AppError("PRODUCT_ARCHIVED", "Some products are archived", { productIds: archived });

  const result = await Product.updateMany({ _id: { $in: ids }, archivedAt: null }, { $set: { supplier: input.supplierId } });
  // Something was archived after the check above: report it instead of a smaller success.
  if (result.matchedCount !== ids.length) {
    throw new AppError("PRODUCT_ARCHIVED", "Some products were archived while assigning", {});
  }
  // matchedCount, not modifiedCount: products already on this supplier still count as assigned.
  return { updated: result.matchedCount };
}
