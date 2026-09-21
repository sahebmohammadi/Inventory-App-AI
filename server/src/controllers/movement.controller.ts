import type { NextFunction, Request, Response } from "express";
import type { MovementCreateInput, MovementQuery } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { signedInAccount } from "../middleware/requireAuth.js";
import {
  createMovement,
  listMovementAuthors,
  listMovements,
  listProductMovements,
} from "../services/movement.service.js";

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await createMovement(req.body as MovementCreateInput, signedInAccount(req)._id), 201);
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items, meta } = await listMovements(req.query as unknown as MovementQuery);
    sendData(res, items, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function listForProduct(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { items, meta } = await listProductMovements(
      req.params.id,
      req.query as unknown as Parameters<typeof listProductMovements>[1],
    );
    sendData(res, items, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function authors(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await listMovementAuthors());
  } catch (err) {
    next(err);
  }
}
