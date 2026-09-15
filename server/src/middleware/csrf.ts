import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";

/**
 * Double-submit-cookie check for session-authenticated unsafe requests. Mounted per-route
 * (server/CLAUDE.md: routes wire middleware and nothing else) — not on register/login (no
 * session yet) or refresh (already protected by the refresh cookie's SameSite=Strict).
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const header = req.get("x-csrf-token");
  const cookie = req.cookies?.csrf_token as string | undefined;

  if (!header || !cookie || header !== cookie) {
    next(new AppError("CSRF_FAILED", "CSRF token missing or invalid"));
    return;
  }
  next();
}
