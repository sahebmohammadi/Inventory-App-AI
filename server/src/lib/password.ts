import bcrypt from "bcrypt";

/** The one bcrypt cost for every stored password hash (PRD §3.3). */
export const BCRYPT_COST = 12;

export function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_COST);
}
