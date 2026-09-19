import { ROUTES } from "@inventory/shared";
import type {
  Category,
  CategoryCreateInput,
  CategoryListItem,
  CategoryQuery,
  CategoryUpdateInput,
  PageMeta,
  Supplier,
  SupplierCreateInput,
  SupplierListItem,
  SupplierQuery,
  SupplierUpdateInput,
} from "@inventory/shared";

import { api } from "@/lib/api";

export interface CatalogPage<TItem> {
  items: TItem[];
  meta: PageMeta;
}

/** Only the parameters a caller sets; the server fills in the defaults (newest first, 12 a page). */
export type CategoryListParams = Partial<CategoryQuery>;
export type SupplierListParams = Partial<SupplierQuery>;

async function listPage<TItem>(url: string, params: object): Promise<CatalogPage<TItem>> {
  const res = await api.get<{ data: TItem[]; meta: PageMeta }>(url, { params });
  return { items: res.data.data, meta: res.data.meta };
}

export function listCategories(params: CategoryListParams): Promise<CatalogPage<CategoryListItem>> {
  return listPage(ROUTES.categories.list, params);
}

export async function createCategory(input: CategoryCreateInput): Promise<Category> {
  const res = await api.post<{ data: Category }>(ROUTES.categories.list, input);
  return res.data.data;
}

export async function updateCategory(id: string, input: CategoryUpdateInput): Promise<Category> {
  const res = await api.patch<{ data: Category }>(ROUTES.categories.byId(id), input);
  return res.data.data;
}

/** An empty 204, or 409 CATEGORY_IN_USE while any product (archived included) uses it. */
export async function deleteCategory(id: string): Promise<void> {
  await api.delete(ROUTES.categories.byId(id));
}

export function listSuppliers(params: SupplierListParams): Promise<CatalogPage<SupplierListItem>> {
  return listPage(ROUTES.suppliers.list, params);
}

export async function createSupplier(input: SupplierCreateInput): Promise<Supplier> {
  const res = await api.post<{ data: Supplier }>(ROUTES.suppliers.list, input);
  return res.data.data;
}

export async function updateSupplier(id: string, input: SupplierUpdateInput): Promise<Supplier> {
  const res = await api.patch<{ data: Supplier }>(ROUTES.suppliers.byId(id), input);
  return res.data.data;
}

/** An empty 204, or 409 SUPPLIER_IN_USE while any product (archived included) uses it. */
export async function deleteSupplier(id: string): Promise<void> {
  await api.delete(ROUTES.suppliers.byId(id));
}
