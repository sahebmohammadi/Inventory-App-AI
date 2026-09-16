import type { Types } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { randomTokenHex, sha256Hex } from "../../lib/crypto.js";
import {
  VERIFICATION_TOKEN_TTL_MS,
  VerificationToken,
  type VerificationTokenDoc,
  type VerificationTokenPurpose,
} from "../../models/verificationToken.model.js";

/**
 * Persists a single-use verification token; issuing a new one of the same purpose
 * invalidates outstanding ones for that user (PRD §3.7). Returns the raw token so a caller
 * that owns an EmailService (Task 1c) can put it in a link — Task 1a itself never sends it.
 */
export async function issueVerificationToken(
  userId: Types.ObjectId,
  purpose: VerificationTokenPurpose,
  payload?: Record<string, unknown>,
): Promise<string> {
  await VerificationToken.updateMany(
    { user: userId, purpose, usedAt: null },
    { usedAt: new Date() },
  );

  const rawToken = randomTokenHex(32);
  await VerificationToken.create({
    user: userId,
    purpose,
    tokenHash: sha256Hex(rawToken),
    payload,
    expiresAt: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS[purpose]),
    usedAt: null,
  });

  return rawToken;
}

const LINK_NAME: Record<VerificationTokenPurpose, string> = {
  EMAIL_VERIFY: "verification link",
  PASSWORD_RESET: "reset link",
  TELEGRAM_LINK: "confirmation link",
};

/**
 * Looks up a raw token for one purpose. Unknown, used and superseded tokens are TOKEN_INVALID;
 * a token past `expiresAt` but not yet purged is TOKEN_EXPIRED. Doesn't consume the token —
 * callers set `usedAt` once their own work succeeds.
 */
export async function findUsableVerificationToken(
  rawToken: string,
  purpose: VerificationTokenPurpose,
): Promise<VerificationTokenDoc> {
  const record = await VerificationToken.findOne({
    tokenHash: sha256Hex(rawToken),
    purpose,
    usedAt: null,
  });

  if (!record) {
    throw new AppError("TOKEN_INVALID", `This ${LINK_NAME[purpose]} is invalid`);
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw new AppError("TOKEN_EXPIRED", `This ${LINK_NAME[purpose]} has expired`);
  }

  return record;
}
