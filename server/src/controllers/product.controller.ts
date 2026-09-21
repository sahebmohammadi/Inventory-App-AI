import type { NextFunction, Request, Response } from "express";
import type {
  BulkSupplierAssignInput,
  ProductCreateInput,
  ProductQuery,
  ProductUpdateInput,
} from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { signedInAccount } from "../middleware/requireAuth.js";
import {
  archiveProduct,
  assignSupplier,
  createProduct,
  getProduct,
  listProducts,
  restoreProduct,
  updateProduct,
} from "../services/product.service.js";

type IdParams = { id: string };

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items, meta } = await listProducts(req.query as unknown as ProductQuery);
    sendData(res, items, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function get(req: Request<IdParams>, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await getProduct(req.params.id));
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await createProduct(req.body as ProductCreateInput, signedInAccount(req)._id), 201);
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request<IdParams>, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await updateProduct(req.params.id, req.body as ProductUpdateInput));
  } catch (err) {
    next(err);
  }
}

export async function archive(req: Request<IdParams>, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await archiveProduct(req.params.id, signedInAccount(req)._id));
  } catch (err) {
    next(err);
  }
}

export async function restore(req: Request<IdParams>, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await restoreProduct(req.params.id));
  } catch (err) {
    next(err);
  }
}

export async function bulkSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await assignSupplier(req.body as BulkSupplierAssignInput));
  } catch (err) {
    next(err);
  }
}
