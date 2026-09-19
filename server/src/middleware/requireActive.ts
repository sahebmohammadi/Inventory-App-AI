import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";
import { signedInAccount } from "./requireAuth.js";

export function requireActive(req: Request, _res: Response, next: NextFunction): void {
  try {
    const { status } = signedInAccount(req);
    if (status === "REJECTED") {
      throw new AppError("ACCOUNT_REJECTED", "This account has been rejected");
    }
    if (status === "PENDING") {
      throw new AppError("ACCOUNT_PENDING", "This account is waiting for approval");
    }
    next();
  } catch (err) {
    next(err);
  }
}
