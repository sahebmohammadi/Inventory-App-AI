import { httpStatusForError, type ErrorCode } from "@inventory/shared";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = httpStatusForError(code);
    this.details = details;
  }
}
