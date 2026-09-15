import type { Request } from "express";
import bcrypt from "bcrypt";
import type { LoginInput, User as UserEntity } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { User } from "../../models/user.model.js";
import { checkLockout, recordAttempt } from "./loginAttempt.service.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { toUserEntity } from "./user.mapper.js";

export async function loginWithPassword(
  input: LoginInput,
  req: Request,
): Promise<{ user: UserEntity; tokens: SessionTokens }> {
  const email = input.email;

  const preLock = await checkLockout(email);
  if (preLock.locked) {
    throw new AppError("ACCOUNT_LOCKED", "Too many failed attempts", {
      retryAfter: preLock.retryAfterSeconds,
    });
  }

  const user = await User.findOne({ email });
  const passwordOk =
    user?.passwordHash != null ? await bcrypt.compare(input.password, user.passwordHash) : false;

  if (!user || !passwordOk) {
    await recordAttempt(email, req.ip, false);

    // Re-check right after recording: if this failure is the 5th in a row, this same
    // request comes back 423, not 401 (AC #15 — the 5th wrong password locks the account).
    const postLock = await checkLockout(email);
    if (postLock.locked) {
      throw new AppError("ACCOUNT_LOCKED", "Too many failed attempts", {
        retryAfter: postLock.retryAfterSeconds,
      });
    }

    // Generic for both "unknown email" and "wrong password" (PRD §3.3).
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password");
  }

  await recordAttempt(email, req.ip, true);

  user.lastLoginAt = new Date();
  await user.save();

  // Tokens are issued regardless of status/emailVerified/mustChangePassword — gating
  // business routes on those is Task 3's guard chain, not login's job.
  const tokens = await issueSession(user, req);
  return { user: toUserEntity(user), tokens };
}
