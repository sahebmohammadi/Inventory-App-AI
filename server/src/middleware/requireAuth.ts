import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { AppError } from "../lib/AppError.js";
import { verifyAccessToken, type AccessTokenPayload } from "../lib/jwt.js";
import type { UserDoc } from "../models/user.model.js";
import { findAccountForToken } from "../services/auth/currentAccount.service.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** The verified token's claims. Use only `sub` and `jti`; the rest may be stale. */
      user?: AccessTokenPayload;
      /** The live Account behind the token — the only source guards read. */
      account?: UserDoc;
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

function verifyToken(token: string): AccessTokenPayload {
  try {
    return verifyAccessToken(token);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError("TOKEN_EXPIRED", "Access token expired");
    }
    throw new AppError("TOKEN_INVALID", "Invalid access token");
  }
}

/**
 * Verifies the access token and loads the Account it names into `req.account`. Checks no Gate
 * on its own; the rest of the chain lives in `guards.ts`.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    req.user = verifyToken(token);
    req.account = await findAccountForToken(req.user.sub);
    next();
  } catch (err) {
    next(err);
  }
}

/** For guards mounted after `requireAuth`: the Account, or a 401 if the chain was miswired. */
export function signedInAccount(req: Request): UserDoc {
  if (!req.account) {
    throw new AppError("UNAUTHORIZED", "Authentication required");
  }
  return req.account;
}
