import type { ErrorCode } from "./errors";

/** PRD §8 response envelope — the only two response shapes the API ever sends. */
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DataEnvelope<T> {
  data: T;
  meta?: PageMeta;
}

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = DataEnvelope<T> | ErrorEnvelope;

export function isErrorEnvelope(body: unknown): body is ErrorEnvelope {
  return (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof (body as ErrorEnvelope).error?.code === "string"
  );
}
