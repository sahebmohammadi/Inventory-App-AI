import type { NextFunction, Request, Response } from "express";
import type { SupplierCreateInput, SupplierQuery, SupplierUpdateInput } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import {
  createSupplier,
  deleteSupplier,
  listSuppliers,
  updateSupplier,
} from "../services/catalog/supplier.service.js";

type IdParams = { id: string };

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items, meta } = await listSuppliers(req.query as unknown as SupplierQuery);
    sendData(res, items, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await createSupplier(req.body as SupplierCreateInput), 201);
  } catch (err) {
    next(err);
  }
}

export async function update(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendData(res, await updateSupplier(req.params.id, req.body as SupplierUpdateInput), 200);
  } catch (err) {
    next(err);
  }
}

export async function remove(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await deleteSupplier(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
