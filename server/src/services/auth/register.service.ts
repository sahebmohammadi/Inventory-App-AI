import type { Request } from "express";
import bcrypt from "bcrypt";
import type { RegisterInput, User as UserEntity } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { User } from "../../models/user.model.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { toUserEntity } from "./user.mapper.js";
import { issueVerificationToken } from "./verificationToken.service.js";

const BCRYPT_COST = 12;

export async function registerWithPassword(
  input: RegisterInput,
  req: Request,
): Promise<{ user: UserEntity; tokens: SessionTokens }> {
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    throw new AppError("DUPLICATE_EMAIL", "An account with this email already exists");
  }

  // Bootstrapping (PRD §3.2): the first account ever created is ADMIN + ACTIVE + verified,
  // with no verification email — otherwise an empty system can never be approved by anyone.
  const isFirstUser = (await User.countDocuments({})) === 0;
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  const user = new User({
    displayName: input.displayName,
    email: input.email,
    passwordHash,
    role: isFirstUser ? "ADMIN" : "STAFF",
    status: isFirstUser ? "ACTIVE" : "PENDING",
    emailVerified: isFirstUser,
    emailVerifiedAt: isFirstUser ? new Date() : null,
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: null,
  });

  await user.save();

  if (!isFirstUser) {
    // Persists the token now; Task 1c wires the actual send (no EmailService exists yet).
    await issueVerificationToken(user._id, "EMAIL_VERIFY");
  }

  const tokens = await issueSession(user, req);
  return { user: toUserEntity(user), tokens };
}
