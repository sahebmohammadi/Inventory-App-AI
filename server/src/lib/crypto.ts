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

// No look-alike characters (0/O, 1/l/I), since an admin reads this out to someone.
const TEMPORARY_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const TEMPORARY_PASSWORD_LENGTH = 16;

/** A random password from a CSPRNG with at least one letter and one digit (PRD §3.3 policy). */
export function randomTemporaryPassword(): string {
  for (;;) {
    let password = "";
    for (let i = 0; i < TEMPORARY_PASSWORD_LENGTH; i += 1) {
      password += TEMPORARY_PASSWORD_ALPHABET[randomInt(0, TEMPORARY_PASSWORD_ALPHABET.length)];
    }
    if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) return password;
  }
}
