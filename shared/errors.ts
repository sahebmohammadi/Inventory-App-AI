/**
 * The full error-code enum (PRD §8 / sub-PRD 06 §2). Every error thrown server-side is an
 * `AppError` carrying one of these codes — never a raw string, never a code invented ad hoc
 * in a controller.
 */
export const ERROR_CODES = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  INVALID_CREDENTIALS: 401,
  OTP_EXPIRED: 401,
  OTP_INVALID: 401,
  SESSION_EXPIRED: 401,
  TOKEN_INVALID: 401,
  TOKEN_EXPIRED: 401,
  FORBIDDEN: 403,
  ACCOUNT_PENDING: 403,
  ACCOUNT_REJECTED: 403,
  EMAIL_UNVERIFIED: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  CSRF_FAILED: 403,
  SELF_ACTION: 403,
  NOT_FOUND: 404,
  DUPLICATE_EMAIL: 409,
  DUPLICATE_SKU: 409,
  DUPLICATE_CATEGORY_TITLE: 409,
  DUPLICATE_SUPPLIER_NAME: 409,
  CATEGORY_IN_USE: 409,
  SUPPLIER_IN_USE: 409,
  INSUFFICIENT_STOCK: 409,
  PRODUCT_ARCHIVED: 409,
  TELEGRAM_ALREADY_LINKED: 409,
  LAST_CREDENTIAL: 409,
  LAST_ADMIN: 409,
  PASSWORD_ALREADY_SET: 409,
  ACCOUNT_LOCKED: 423,
  RATE_LIMITED: 429,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export function httpStatusForError(code: ErrorCode): number {
  return ERROR_CODES[code];
}

/** The 403 codes that route to a full-screen state instead of a toast (PRD §9). */
export const GATE_ERROR_CODES = [
  "ACCOUNT_PENDING",
  "ACCOUNT_REJECTED",
  "EMAIL_UNVERIFIED",
  "PASSWORD_CHANGE_REQUIRED",
] as const satisfies readonly ErrorCode[];

export type GateErrorCode = (typeof GATE_ERROR_CODES)[number];

export function isGateErrorCode(code: string): code is GateErrorCode {
  return (GATE_ERROR_CODES as readonly string[]).includes(code);
}
