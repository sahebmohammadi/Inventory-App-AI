import type { CredentialMethod, User as UserEntity } from "@inventory/shared";
import type { Types } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { hashPassword } from "../../lib/password.js";
import { User, type UserDoc } from "../../models/user.model.js";
import { toUserEntity } from "./user.mapper.js";

export async function loadAccount(userId: Types.ObjectId): Promise<UserDoc> {
  const account = await User.findById(userId);
  if (!account) {
    throw new AppError("UNAUTHORIZED", "Authentication required");
  }
  return account;
}

/**
 * POST /auth/password/set — adds a password Credential to an Account that has none. The
 * filter makes "has no password" part of the write, so two concurrent sets can't both land.
 */
export async function setPassword(userId: Types.ObjectId, password: string): Promise<UserEntity> {
  const passwordHash = await hashPassword(password);
  const updated = await User.findOneAndUpdate(
    { _id: userId, passwordHash: null },
    { $set: { passwordHash } },
    { returnDocument: "after" },
  );
  if (!updated) {
    await loadAccount(userId);
    throw new AppError("PASSWORD_ALREADY_SET", "This account already has a password");
  }
  return toUserEntity(updated);
}

const REMOVAL = {
  password: {
    isHeld: (account: UserDoc) => Boolean(account.passwordHash),
    othersRemain: { telegramId: { $ne: null } },
    unset: { passwordHash: 1 },
    lastMessage: "Your password is your only way to sign in",
  },
  telegram: {
    isHeld: (account: UserDoc) => account.telegramId != null,
    othersRemain: { passwordHash: { $ne: null } },
    unset: { telegramId: 1, telegramUsername: 1 },
    lastMessage: "Telegram is this account's only way to sign in",
  },
} as const;

/**
 * Removes one Credential, keeping the Credential invariant (PRD §3.2). The pre-validate hook
 * alone can't: `save()` checks the copy in memory and writes only the changed path, so two
 * concurrent removals of different Credentials would both pass and leave none. Requiring the
 * other Credential in the update's filter makes the check and the write one atomic step.
 * Removing a Credential the Account doesn't hold is a no-op.
 */
export async function removeCredential(
  userId: Types.ObjectId,
  method: CredentialMethod,
): Promise<UserEntity> {
  const rule = REMOVAL[method];
  const updated = await User.findOneAndUpdate(
    { _id: userId, ...rule.othersRemain },
    { $unset: rule.unset },
    { returnDocument: "after" },
  );
  if (updated) return toUserEntity(updated);

  const account = await loadAccount(userId);
  if (!rule.isHeld(account)) return toUserEntity(account);
  throw new AppError("LAST_CREDENTIAL", rule.lastMessage);
}


function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

/**
 * Attaches a Linked Telegram to an Account that has none. "Has none" is part of the update's
 * filter and the unique index on `telegramId` refuses a Telegram account linked elsewhere, so
 * neither check can be raced.
 */
export async function attachTelegram(
  userId: Types.ObjectId,
  telegramId: number,
  telegramUsername: string | undefined,
): Promise<UserDoc> {
  let updated: UserDoc | null;
  try {
    updated = await User.findOneAndUpdate(
      { _id: userId, telegramId: null },
      telegramUsername
        ? { $set: { telegramId, telegramUsername } }
        : { $set: { telegramId }, $unset: { telegramUsername: 1 } },
      { returnDocument: "after" },
    );
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError("TELEGRAM_ALREADY_LINKED", "This Telegram account is already linked elsewhere");
    }
    throw err;
  }
  if (!updated) {
    throw new AppError("TELEGRAM_ALREADY_LINKED", "This account already has a Linked Telegram");
  }
  return updated;
}
