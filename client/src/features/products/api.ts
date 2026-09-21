import { ROUTES } from "@inventory/shared";
import type {
  BulkSupplierAssignInput,
  MovementCreateInput,
  MovementEntity,
  PageMeta,
  ProductCreateInput,
  ProductListItem,
  ProductQuery,
  ProductUpdateInput,
} from "@inventory/shared";

import { api } from "@/lib/api";

export interface ProductPage {
  items: ProductListItem[];
  meta: PageMeta;
}

/** Only the parameters a caller sets; the server fills in the defaults. */
export type ProductListParams = Partial<ProductQuery>;

export async function listProducts(params: ProductListParams): Promise<ProductPage> {
  const res = await api.get<{ data: ProductListItem[]; meta: PageMeta }>(ROUTES.products.list, { params });
  return { items: res.data.data, meta: res.data.meta };
}

export async function createProduct(input: ProductCreateInput): Promise<ProductListItem> {
  const res = await api.post<{ data: ProductListItem }>(ROUTES.products.list, input);
  return res.data.data;
}

export async function updateProduct(id: string, input: ProductUpdateInput): Promise<ProductListItem> {
  const res = await api.patch<{ data: ProductListItem }>(ROUTES.products.byId(id), input);
  return res.data.data;
}

export async function archiveProduct(id: string): Promise<ProductListItem> {
  const res = await api.post<{ data: ProductListItem }>(ROUTES.products.archive(id));
  return res.data.data;
}

export async function restoreProduct(id: string): Promise<ProductListItem> {
  const res = await api.post<{ data: ProductListItem }>(ROUTES.products.restore(id));
  return res.data.data;
}

/** One product by id, archived ones included. */
export async function getProduct(id: string): Promise<ProductListItem> {
  const res = await api.get<{ data: ProductListItem }>(ROUTES.products.byId(id));
  return res.data.data;
}

export async function assignSupplier(input: BulkSupplierAssignInput): Promise<{ updated: number }> {
  const res = await api.patch<{ data: { updated: number } }>(ROUTES.products.bulkSupplier, input);
  return res.data.data;
}

export interface MovementPage {
  items: MovementEntity[];
  meta: PageMeta;
}

export interface ProductMovementParams {
  type?: MovementEntity["type"];
  page: number;
  limit: number;
}

export async function recordMovement(input: MovementCreateInput): Promise<MovementEntity> {
  const res = await api.post<{ data: MovementEntity }>(ROUTES.movements.list, input);
  return res.data.data;
}

export async function listProductMovements(id: string, params: ProductMovementParams): Promise<MovementPage> {
  const res = await api.get<{ data: MovementEntity[]; meta: PageMeta }>(ROUTES.products.movements(id), { params });
  return { items: res.data.data, meta: res.data.meta };
}
