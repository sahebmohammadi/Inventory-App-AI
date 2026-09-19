import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";
import { signedInAccount } from "./requireAuth.js";

/** Holds back an Account on a temporary password until it sets its own. */
export function requirePasswordChanged(req: Request, _res: Response, next: NextFunction): void {
  try {
    if (signedInAccount(req).mustChangePassword) {
      throw new AppError("PASSWORD_CHANGE_REQUIRED", "Set a new password to continue");
    }
    next();
  } catch (err) {
    next(err);
  }
}
