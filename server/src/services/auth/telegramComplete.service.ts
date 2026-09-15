import type { Request } from "express";
import type { TelegramCompleteInput, TelegramCompleteResponse } from "@inventory/shared";

import { env } from "../../config/env.js";
import { AppError } from "../../lib/AppError.js";
import { User } from "../../models/user.model.js";
import { getEmailService } from "../email/index.js";
import { resolveBootstrapAccountFields } from "./accountBootstrap.service.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { findLiveSession } from "./telegramSession.service.js";
import { toUserEntity } from "./user.mapper.js";
import { issueVerificationToken } from "./verificationToken.service.js";

const MAX_COMPLETE_ATTEMPTS = 5;

/**
 * POST /auth/telegram/complete. Only case (i) from the spec — a brand-new email — lands
 * here; case (ii) (email belongs to a password-only Account, needs Link confirmation) and
 * case (iii) (409 TELEGRAM_ALREADY_LINKED) are a later ticket. An email that's already taken
 * is refused as `DUPLICATE_EMAIL` in the meantime, the same code password registration uses.
 */
export async function completeTelegramProfile(
  input: TelegramCompleteInput,
  req: Request,
): Promise<{ response: TelegramCompleteResponse; tokens: SessionTokens | null }> {
  const session = await findLiveSession(input.sessionId);
  if (!session) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  if (session.status !== "AWAITING_PROFILE") {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  session.completeAttempts += 1;
  if (session.completeAttempts > MAX_COMPLETE_ATTEMPTS) {
    await session.save();
    throw new AppError("RATE_LIMITED", "Too many attempts to complete sign-in");
  }

  const existing = await User.findOne({ email: input.email });
  if (existing) {
    await session.save();
    throw new AppError("DUPLICATE_EMAIL", "An account with this email already exists");
  }

  const { isFirstAccount, fields } = await resolveBootstrapAccountFields();

  const user = new User({
    displayName: input.displayName,
    email: input.email,
    // AWAITING_PROFILE is only reached after the bot captured a Telegram id (verify's case b).
    telegramId: session.telegramId!,
    telegramUsername: session.telegramUsername,
    role: fields.role,
    status: fields.status,
    emailVerified: fields.emailVerified,
    emailVerifiedAt: fields.emailVerifiedAt,
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: new Date(),
  });

  await user.save();

  if (!isFirstAccount) {
    const rawToken = await issueVerificationToken(user._id, "EMAIL_VERIFY");
    const url = `${env.CLIENT_ORIGIN}/verify-email?token=${rawToken}`;
    await getEmailService().sendEmailVerification(user.email, {
      displayName: user.displayName,
      url,
    });
  }

  session.status = "CONSUMED";
  session.user = user._id;
  await session.save();

  const tokens = await issueSession(user, req);
  return { response: { status: "CONSUMED", user: toUserEntity(user) }, tokens };
}
