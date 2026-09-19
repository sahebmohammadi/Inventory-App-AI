import type { NextFunction, Request, Response } from "express";
import { can, type Permission } from "@inventory/shared";

import { AppError } from "../lib/AppError.js";
import { signedInAccount } from "./requireAuth.js";

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!can(signedInAccount(req).role, permission)) {
        throw new AppError("FORBIDDEN", "You don't have permission to do this");
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
