import type { NextFunction, Request, Response } from "express";
import type { CategoryCreateInput, CategoryQuery, CategoryUpdateInput } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../services/catalog/category.service.js";

type IdParams = { id: string };

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items, meta } = await listCategories(req.query as unknown as CategoryQuery);
    sendData(res, items, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await createCategory(req.body as CategoryCreateInput), 201);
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
    sendData(res, await updateCategory(req.params.id, req.body as CategoryUpdateInput), 200);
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
    await deleteCategory(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
