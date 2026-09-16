import type { Request } from "express";
import type { TelegramCompleteInput, TelegramCompleteResponse } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { User, type UserDoc } from "../../models/user.model.js";
import type { AuthSessionDoc } from "../../models/authSession.model.js";
import { buildAppLink } from "../../lib/appLink.js";
import { devMailUrlFor } from "../email/devMailUrl.js";
import { dispatchEmail } from "../email/emailDispatch.js";
import { resolveBootstrapAccountFields } from "./accountBootstrap.service.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { findLiveSession } from "./telegramSession.service.js";
import { toUserEntity } from "./user.mapper.js";
import { issueVerificationToken } from "./verificationToken.service.js";

const MAX_COMPLETE_ATTEMPTS = 5;

/**
 * Case (ii): the email belongs to an Account with no Linked Telegram. Issues no Device
 * session — attaching Telegram happens only once someone clicks the link from that inbox
 * (the anti-takeover control: knowing an email alone must never be enough to sign in as it).
 */
async function beginLinkConfirmation(
  session: AuthSessionDoc,
  account: UserDoc,
): Promise<TelegramCompleteResponse> {
  const rawToken = await issueVerificationToken(account._id, "TELEGRAM_LINK", {
    telegramId: session.telegramId,
    telegramUsername: session.telegramUsername,
  });
  const url = buildAppLink("/link-telegram", rawToken);

  dispatchEmail(account._id, "TELEGRAM_LINK", (email) =>
    email.sendTelegramLinkConfirmation(account.email, {
      displayName: account.displayName,
      url,
      telegramUsername: session.telegramUsername,
    }),
  );

  session.status = "AWAITING_EMAIL_CONFIRM";
  await session.save();

  const devMailUrl = devMailUrlFor(url);

  return { status: "AWAITING_EMAIL_CONFIRM", ...(devMailUrl ? { devMailUrl } : {}) };
}

/**
 * POST /auth/telegram/complete. Case (i): a brand-new email creates the Account. Case (ii):
 * the email belongs to a password-only Account — no sign-in yet, just a Link confirmation
 * email. Case (iii): the email's Account already has a different Linked Telegram — refused
 * outright, nothing created or sent (PRD Assumption 6: revealing the Account exists is
 * accepted).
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
    if (existing.telegramId != null) {
      await session.save();
      throw new AppError("TELEGRAM_ALREADY_LINKED", "This account already has a different Linked Telegram");
    }

    const response = await beginLinkConfirmation(session, existing);
    return { response, tokens: null };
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
    const url = buildAppLink("/verify-email", rawToken);
    dispatchEmail(user._id, "EMAIL_VERIFY", (email) =>
      email.sendEmailVerification(user.email, { displayName: user.displayName, url }),
    );
  }

  session.status = "CONSUMED";
  session.user = user._id;
  await session.save();

  const tokens = await issueSession(user, req);
  return { response: { status: "CONSUMED", user: toUserEntity(user) }, tokens };
}
