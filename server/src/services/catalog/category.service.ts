import type {
  Category as CategoryEntity,
  CategoryCreateInput,
  CategoryListItem,
  CategoryQuery,
  CategoryUpdateInput,
  PageMeta,
} from "@inventory/shared";
import { isValidObjectId } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { findPage, searchFilter } from "../../lib/listPage.js";
import { isDuplicateKeyError } from "../../lib/mongoErrors.js";
import { Category, type CategoryAttrs, type CategoryDoc } from "../../models/category.model.js";
import { countProductsReferencing, productCountsFor } from "./productUsage.js";

export function toCategoryEntity(doc: CategoryDoc): CategoryEntity {
  return {
    _id: doc._id.toString(),
    title: doc.title,
    ...(doc.description === undefined ? {} : { description: doc.description }),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function findCategory(id: string): Promise<CategoryDoc> {
  const category = isValidObjectId(id) ? await Category.findById(id) : null;
  if (!category) {
    throw new AppError("NOT_FOUND", "Category not found");
  }
  return category;
}

async function saveCategory(category: CategoryDoc): Promise<CategoryEntity> {
  try {
    return toCategoryEntity(await category.save());
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError("DUPLICATE_CATEGORY_TITLE", "A category with this title already exists");
    }
    throw err;
  }
}

/** GET /categories */
export async function listCategories(
  query: CategoryQuery,
): Promise<{ items: CategoryListItem[]; meta: PageMeta }> {
  const { docs, meta } = await findPage(Category, searchFilter<CategoryAttrs>(query.search, ["title", "description"]), {
    sortField: query.sort === "title" ? "titleKey" : "createdAt",
    order: query.order,
    page: query.page,
    limit: query.limit,
  });
  const counts = await productCountsFor(
    "category",
    docs.map((doc) => doc._id),
  );
  const items = docs.map((doc) => ({
    ...toCategoryEntity(doc),
    productCount: counts.get(doc._id.toString()) ?? 0,
  }));
  return { items, meta };
}

export function createCategory(input: CategoryCreateInput): Promise<CategoryEntity> {
  return saveCategory(new Category(input));
}

/** PATCH /categories/:id — `null` clears the description, an absent key leaves it. */
export async function updateCategory(id: string, patch: CategoryUpdateInput): Promise<CategoryEntity> {
  const category = await findCategory(id);
  if (patch.title !== undefined) category.title = patch.title;
  if (patch.description !== undefined) category.set("description", patch.description ?? undefined);
  return saveCategory(category);
}

/** DELETE /categories/:id — refused while any product, archived included, still uses it. */
export async function deleteCategory(id: string): Promise<void> {
  const category = await findCategory(id);
  const productCount = await countProductsReferencing("category", category._id);
  if (productCount > 0) {
    throw new AppError("CATEGORY_IN_USE", "This category is used by products", { productCount });
  }
  await category.deleteOne();
}
