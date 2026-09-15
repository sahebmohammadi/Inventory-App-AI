import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { AppError } from "../lib/AppError.js";
import { verifyAccessToken, type AccessTokenPayload } from "../lib/jwt.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

function extractAccessToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.access_token as string | undefined;
  if (fromCookie) return fromCookie;

  const header = req.get("x-access-token");
  if (header) return header;

  const authorization = req.get("authorization");
  if (authorization?.startsWith("Bearer ")) return authorization.slice("Bearer ".length);

  return undefined;
}

/**
 * Verifies the access token only — attaches `req.user`. Deliberately does not check
 * `status`/`emailVerified`/`mustChangePassword`; that guard chain is Task 3's job.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractAccessToken(req);
  if (!token) {
    next(new AppError("UNAUTHORIZED", "Authentication required"));
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError("TOKEN_EXPIRED", "Access token expired"));
      return;
    }
    next(new AppError("TOKEN_INVALID", "Invalid access token"));
  }
}
