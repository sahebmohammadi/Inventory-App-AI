import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import { AppError } from "../lib/AppError.js";

type ValidationSource = "body" | "query" | "params";

/**
 * The only place request input is checked against a schema — always one imported from
 * `/shared`, never a hand-rolled parallel check (root CLAUDE.md). Normalizes `req[source]`
 * to the parsed result so downstream code sees trimmed/lowercased/coerced values.
 */
export function validate<T>(schema: ZodType<T>, source: ValidationSource = "body") {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const target = req[source];
    const result = schema.safeParse(target);

    if (!result.success) {
      next(new AppError("VALIDATION_ERROR", "Validation failed", result.error.flatten()));
      return;
    }

    if (source === "body") {
      req.body = result.data;
    } else if (source === "params") {
      req.params = result.data as Request["params"];
    } else {
      // Express 5 exposes `req.query` as a getter, so it's redefined rather than assigned.
      Object.defineProperty(req, "query", {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    next();
  };
}
