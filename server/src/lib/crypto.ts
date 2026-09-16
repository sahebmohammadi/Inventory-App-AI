import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createHash } from "node:crypto";

export function randomTokenHex(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

/** A 6-digit numeric OTP from a CSPRNG, zero-padded. */
export function randomOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Constant-time comparison of two hex-encoded hashes — never `===` on secret-derived values. */
export function hashesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Constant-time comparison of two plain (non-hex) secret strings, e.g. a webhook token. */
export function secretsMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
