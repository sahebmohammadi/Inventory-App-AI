import type {
  PageMeta,
  Supplier as SupplierEntity,
  SupplierCreateInput,
  SupplierListItem,
  SupplierQuery,
  SupplierUpdateInput,
} from "@inventory/shared";
import { isValidObjectId } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { findPage, searchFilter } from "../../lib/listPage.js";
import { isDuplicateKeyError } from "../../lib/mongoErrors.js";
import { Supplier, type SupplierAttrs, type SupplierDoc } from "../../models/supplier.model.js";
import { countProductsReferencing, productCountsFor } from "./productUsage.js";

const CONTACT_FIELDS = ["contactPerson", "phone", "telegram", "email", "address", "notes"] as const;

export function toSupplierEntity(doc: SupplierDoc): SupplierEntity {
  const entity: SupplierEntity = {
    _id: doc._id.toString(),
    name: doc.name,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
  for (const field of CONTACT_FIELDS) {
    const value = doc[field];
    if (value !== undefined) entity[field] = value;
  }
  return entity;
}

async function findSupplier(id: string): Promise<SupplierDoc> {
  const supplier = isValidObjectId(id) ? await Supplier.findById(id) : null;
  if (!supplier) {
    throw new AppError("NOT_FOUND", "Supplier not found");
  }
  return supplier;
}

async function saveSupplier(supplier: SupplierDoc): Promise<SupplierEntity> {
  try {
    return toSupplierEntity(await supplier.save());
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError("DUPLICATE_SUPPLIER_NAME", "A supplier with this name already exists");
    }
    throw err;
  }
}

/** GET /suppliers */
export async function listSuppliers(
  query: SupplierQuery,
): Promise<{ items: SupplierListItem[]; meta: PageMeta }> {
  const filter = searchFilter<SupplierAttrs>(query.search, ["name", "contactPerson", "email"]);
  const { docs, meta } = await findPage(Supplier, filter, {
    sortField: query.sort === "name" ? "nameKey" : "createdAt",
    order: query.order,
    page: query.page,
    limit: query.limit,
  });
  const counts = await productCountsFor(
    "supplier",
    docs.map((doc) => doc._id),
  );
  const items = docs.map((doc) => ({
    ...toSupplierEntity(doc),
    productCount: counts.get(doc._id.toString()) ?? 0,
  }));
  return { items, meta };
}

export function createSupplier(input: SupplierCreateInput): Promise<SupplierEntity> {
  return saveSupplier(new Supplier(input));
}

/** PATCH /suppliers/:id — `null` clears a contact field, an absent key leaves it. */
export async function updateSupplier(id: string, patch: SupplierUpdateInput): Promise<SupplierEntity> {
  const supplier = await findSupplier(id);
  if (patch.name !== undefined) supplier.name = patch.name;
  for (const field of CONTACT_FIELDS) {
    const value = patch[field];
    if (value !== undefined) supplier.set(field, value ?? undefined);
  }
  return saveSupplier(supplier);
}

/** DELETE /suppliers/:id — refused while any product, archived included, still uses it. */
export async function deleteSupplier(id: string): Promise<void> {
  const supplier = await findSupplier(id);
  const productCount = await countProductsReferencing("supplier", supplier._id);
  if (productCount > 0) {
    throw new AppError("SUPPLIER_IN_USE", "This supplier is used by products", { productCount });
  }
  await supplier.deleteOne();
}
