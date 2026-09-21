import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";
import { sendData } from "../lib/response.js";
import { reconcile } from "../services/stock.service.js";

/** Strict, so `?fix=1` fails loudly instead of quietly running as a dry run. */
function wantsFix(value: unknown): boolean {
  if (value === undefined || value === "false") return false;
  if (value === "true") return true;
  throw new AppError("VALIDATION_ERROR", "fix must be true or false");
}

export async function run(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await reconcile({ fix: wantsFix(req.query.fix) }));
  } catch (err) {
    next(err);
  }
}
