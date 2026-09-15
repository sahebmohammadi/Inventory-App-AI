import type { Request } from "express";
import type {
  TelegramSessionStartResponse,
  TelegramSessionStatusResponse,
  TelegramVerifyInput,
  TelegramVerifyResponse,
} from "@inventory/shared";

import { env } from "../../config/env.js";
import { AppError } from "../../lib/AppError.js";
import { hashesMatch, randomTokenHex, sha256Hex } from "../../lib/crypto.js";
import { AuthSession, type AuthSessionDoc } from "../../models/authSession.model.js";
import { User } from "../../models/user.model.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { toUserEntity } from "./user.mapper.js";

const START_TTL_MS = 5 * 60 * 1000;
export const OTP_TTL_MS = 2 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 3;

export async function findLiveSession(sessionId: string): Promise<AuthSessionDoc | null> {
  const session = await AuthSession.findOne({ sessionIdHash: sha256Hex(sessionId) });
  if (!session || session.expiresAt.getTime() < Date.now()) {
    return null;
  }
  return session;
}

/** POST /auth/telegram/session — starts the handshake with a fresh nonce and opaque id. */
export async function startTelegramSession(): Promise<TelegramSessionStartResponse> {
  const sessionId = randomTokenHex(32);
  const nonce = randomTokenHex(32);
  const expiresAt = new Date(Date.now() + START_TTL_MS);

  await AuthSession.create({
    sessionIdHash: sha256Hex(sessionId),
    nonceHash: sha256Hex(nonce),
    purpose: "LOGIN",
    status: "AWAITING_START",
    user: null,
    attempts: 0,
    resends: 0,
    expiresAt,
  });

  return {
    sessionId,
    deepLink: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${nonce}`,
    expiresAt: expiresAt.toISOString(),
  };
}

/** GET /auth/telegram/session/:id — polled every 2s while the handshake is live. */
export async function getTelegramSessionStatus(
  sessionId: string,
): Promise<TelegramSessionStatusResponse> {
  const session = await findLiveSession(sessionId);
  if (!session) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  return {
    status: session.status,
    expiresAt: session.expiresAt.toISOString(),
    attemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - session.attempts),
    resendsLeft: 3,
    resendAvailableAt: null,
    ...(session.status === "AWAITING_PROFILE"
      ? { prefill: { displayName: session.prefillDisplayName ?? "" } }
      : {}),
  };
}

/**
 * POST /auth/telegram/verify. Case (a), a Telegram id already linked to an Account, signs in
 * whatever that Account's status or verification (Task 3 gates business routes, not this).
 * Case (b), an unrecognised Telegram id, only advances the Auth session state — creating the
 * Account from here is a separate ticket's job.
 */
export async function verifyTelegramCode(
  input: TelegramVerifyInput,
  req: Request,
): Promise<{ response: TelegramVerifyResponse; tokens: SessionTokens | null }> {
  const session = await findLiveSession(input.sessionId);
  if (!session) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  if (session.status !== "AWAITING_OTP" || !session.otpHash || !session.otpExpiresAt) {
    throw new AppError("OTP_INVALID", "Incorrect code");
  }

  if (session.otpExpiresAt.getTime() < Date.now()) {
    throw new AppError("OTP_EXPIRED", "This code has expired");
  }

  if (!hashesMatch(sha256Hex(input.code), session.otpHash)) {
    session.attempts += 1;
    if (session.attempts >= MAX_OTP_ATTEMPTS) {
      await session.deleteOne();
    } else {
      await session.save();
    }
    throw new AppError("OTP_INVALID", "Incorrect code");
  }

  const user = session.telegramId != null ? await User.findOne({ telegramId: session.telegramId }) : null;

  if (user) {
    session.status = "CONSUMED";
    session.user = user._id;
    await session.save();

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueSession(user, req);
    return { response: { status: "CONSUMED", user: toUserEntity(user) }, tokens };
  }

  session.status = "AWAITING_PROFILE";
  session.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await session.save();

  return {
    response: {
      status: "AWAITING_PROFILE",
      prefill: { displayName: session.prefillDisplayName ?? "" },
    },
    tokens: null,
  };
}
