import type { NextFunction, Request, Response } from "express";

import { AppError } from "../lib/AppError.js";
import { consumeRateLimit } from "../services/rateLimit/rateLimiter.service.js";

interface RateLimit {
  /** Names the limited action; keeps each route's counter separate for the same IP. */
  name: string;
  limit: number;
  windowMs: number;
}

/**
 * Per-IP abuse limit (PRD §3.10). Mounted first on a route so malformed requests count too.
 * `req.ip` is the socket address unless Express's `trust proxy` is configured.
 */
export function rateLimitByIp({ name, limit, windowMs }: RateLimit) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      await consumeRateLimit(`${name}:ip:${req.ip ?? "unknown"}`, limit, windowMs);
      next();
    } catch (err) {
      next(err);
    }
  };
}

interface AccountRateLimit extends RateLimit {
  /**
   * Which Account the counter belongs to. Defaults to the signed-in one; admin routes that act
   * on someone else pass the target, so they share that Account's counter.
   */
  accountId?: (req: Request) => string | undefined;
}

const signedInAccountId = (req: Request): string | undefined => req.user?.sub;

/**
 * Per-Account abuse limit (PRD §3.10). Mount after `requireAuth`; routes that share `name` share
 * one counter per Account.
 */
export function rateLimitByAccount({
  name,
  limit,
  windowMs,
  accountId = signedInAccountId,
}: AccountRateLimit) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = accountId(req);
      if (!id) {
        throw new AppError("UNAUTHORIZED", "Authentication required");
      }
      await consumeRateLimit(`${name}:account:${id}`, limit, windowMs);
      next();
    } catch (err) {
      next(err);
    }
  };
}
