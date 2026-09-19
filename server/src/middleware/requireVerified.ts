import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";
import { signedInAccount } from "./requireAuth.js";

export function requireVerified(req: Request, _res: Response, next: NextFunction): void {
  try {
    if (!signedInAccount(req).emailVerified) {
      throw new AppError("EMAIL_UNVERIFIED", "Verify your email to continue");
    }
    next();
  } catch (err) {
    next(err);
  }
}
