import type { ErrorRequestHandler } from "express";
import type { ErrorEnvelope } from "@inventory/shared";

import { AppError } from "../lib/AppError.js";
import { sendError } from "../lib/response.js";

/**
 * The only place an error becomes an ErrorEnvelope response. No raw Mongoose/Express error
 * ever reaches the client — anything not already an AppError is folded into an opaque 500.
 *
 * The fallback below tags the envelope "INTERNAL_ERROR", which is not in /shared's
 * ErrorCode enum (it has no generic 500 entry) — see the CONTRACT-CHANGES.md entry filed
 * for this gap. Status is set explicitly to 500 rather than derived from the enum.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const retryAfter = err.details?.retryAfter;
    if (typeof retryAfter === "number") {
      res.set("Retry-After", String(retryAfter));
    }
    sendError(res, err);
    return;
  }

  console.error(err);

  const body: ErrorEnvelope = {
    error: {
      code: "INTERNAL_ERROR" as ErrorEnvelope["error"]["code"],
      message: "Unexpected server error",
    },
  };
  res.status(500).json(body);
};
