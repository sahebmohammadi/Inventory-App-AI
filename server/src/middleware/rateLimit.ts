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

/**
 * Per-Account abuse limit (PRD §3.10). Mount after `requireAuth`; routes that share `name` share
 * one counter per Account.
 */
export function rateLimitByAccount({ name, limit, windowMs }: RateLimit) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError("UNAUTHORIZED", "Authentication required");
      }
      await consumeRateLimit(`${name}:account:${req.user.sub}`, limit, windowMs);
      next();
    } catch (err) {
      next(err);
    }
  };
}
