import type { Response } from "express";
import type { DataEnvelope, ErrorEnvelope, PageMeta } from "@inventory/shared";

import type { AppError } from "./AppError.js";

export function sendData<T>(res: Response, data: T, status = 200, meta?: PageMeta): void {
  const body: DataEnvelope<T> = meta === undefined ? { data } : { data, meta };
  res.status(status).json(body);
}

export function sendError(res: Response, error: AppError): void {
  const body: ErrorEnvelope = {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    },
  };
  res.status(error.status).json(body);
}
