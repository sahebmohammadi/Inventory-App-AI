import type { Request } from "express";
import type { Types } from "mongoose";
import type {
  TelegramResendInput,
  TelegramSessionStartResponse,
  TelegramSessionStatusResponse,
  TelegramVerifyInput,
  TelegramVerifyResponse,
} from "@inventory/shared";

import { env } from "../../config/env.js";
import { AppError } from "../../lib/AppError.js";
import { hashesMatch, randomOtp, randomTokenHex, sha256Hex } from "../../lib/crypto.js";
import {
  AuthSession,
  type AuthSessionDoc,
  type AuthSessionPurpose,
} from "../../models/authSession.model.js";
import { User, type UserDoc } from "../../models/user.model.js";
import { getTelegramSender } from "../telegram/telegramSender.js";
import { attachTelegram } from "./credentials.service.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { toUserEntity } from "./user.mapper.js";

const START_TTL_MS = 5 * 60 * 1000;
export const OTP_TTL_MS = 2 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 3;
const MAX_OTP_RESENDS = 3;
const RESEND_COOLDOWN_MS = 60 * 1000;

export async function findLiveSession(sessionId: string): Promise<AuthSessionDoc | null> {
  const session = await AuthSession.findOne({ sessionIdHash: sha256Hex(sessionId) });
  if (!session || session.expiresAt.getTime() < Date.now()) {
    return null;
  }
  return session;
}

async function createAuthSession(
  purpose: AuthSessionPurpose,
  user: Types.ObjectId | null,
): Promise<TelegramSessionStartResponse> {
  const sessionId = randomTokenHex(32);
  const nonce = randomTokenHex(32);
  const expiresAt = new Date(Date.now() + START_TTL_MS);

  await AuthSession.create({
    sessionIdHash: sha256Hex(sessionId),
    nonceHash: sha256Hex(nonce),
    purpose,
    status: "AWAITING_START",
    user,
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

/** POST /auth/telegram/session — starts the handshake with a fresh nonce and opaque id. */
export async function startTelegramSession(): Promise<TelegramSessionStartResponse> {
  return createAuthSession("LOGIN", null);
}

/**
 * POST /auth/telegram/link/session — the same handshake, bound to the signed-in Account, which
 * links Telegram on a correct code instead of signing in (PRD §3.4 "Linking from profile").
 * One live link attempt per Account: starting another abandons the previous one.
 */
export async function startTelegramLinkSession(account: UserDoc): Promise<TelegramSessionStartResponse> {
  if (account.telegramId != null) {
    throw new AppError("TELEGRAM_ALREADY_LINKED", "This account already has a Linked Telegram");
  }
  await AuthSession.deleteMany({
    purpose: "LINK_TELEGRAM",
    user: account._id,
    status: { $ne: "CONSUMED" },
  });
  return createAuthSession("LINK_TELEGRAM", account._id);
}

/** The bot's code message; a link attempt says so, so nobody mistakes it for a sign-in. */
export function otpMessage(purpose: AuthSessionPurpose, otp: string, isResend: boolean): string {
  const what = purpose === "LINK_TELEGRAM" ? "code to link Telegram to your account" : "sign-in code";
  return (
    `Your ${isResend ? "new " : ""}${what} is ${otp}\n\n` +
    "Never share this code with anyone, even someone claiming to be support."
  );
}

function resendAvailableAt(session: AuthSessionDoc): string | null {
  return session.lastSentAt ? new Date(session.lastSentAt.getTime() + RESEND_COOLDOWN_MS).toISOString() : null;
}

function buildStatusResponse(session: AuthSessionDoc): TelegramSessionStatusResponse {
  return {
    status: session.status,
    expiresAt: session.expiresAt.toISOString(),
    attemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - session.attempts),
    resendsLeft: Math.max(0, MAX_OTP_RESENDS - session.resends),
    resendAvailableAt: resendAvailableAt(session),
    ...(session.status === "AWAITING_PROFILE"
      ? { prefill: { displayName: session.prefillDisplayName ?? "" } }
      : {}),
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

  return buildStatusResponse(session);
}

/**
 * POST /auth/telegram/resend. Only live while `AWAITING_OTP`; resets the 2-minute OTP window
 * without touching `attempts`, extends the Auth session to cover the new window, and is capped
 * at 3 resends per session with a 60s cooldown measured from the last send (the original code
 * included, so the first resend is gated exactly like every one after it).
 *
 * The Telegram send happens before any write, so a failed send never invalidates the code the
 * person already has. The write that follows is a single atomic `findOneAndUpdate` re-checking
 * `resends < MAX_OTP_RESENDS` — two concurrent resends can't both slip past the cap the way two
 * `session.save()` calls built on a stale in-memory read could.
 */
export async function resendTelegramCode(input: TelegramResendInput): Promise<TelegramSessionStatusResponse> {
  const session = await findLiveSession(input.sessionId);
  if (!session || session.status !== "AWAITING_OTP" || session.telegramId == null) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  if (session.resends >= MAX_OTP_RESENDS) {
    throw new AppError("RATE_LIMITED", "No more codes can be requested for this sign-in attempt");
  }

  const now = Date.now();
  if (session.lastSentAt) {
    const availableAt = session.lastSentAt.getTime() + RESEND_COOLDOWN_MS;
    if (availableAt > now) {
      throw new AppError("RATE_LIMITED", "Please wait before requesting a new code", {
        retryAfter: Math.ceil((availableAt - now) / 1000),
      });
    }
  }

  const otp = randomOtp();
  const otpExpiresAt = new Date(now + OTP_TTL_MS);

  await getTelegramSender().sendMessage(
    session.telegramId,
    otpMessage(session.purpose, otp, true),
  );

  const updated = await AuthSession.findOneAndUpdate(
    { _id: session._id, status: "AWAITING_OTP", resends: { $lt: MAX_OTP_RESENDS } },
    {
      $set: {
        otpHash: sha256Hex(otp),
        otpExpiresAt,
        lastSentAt: new Date(now),
        ...(session.expiresAt.getTime() < otpExpiresAt.getTime() ? { expiresAt: otpExpiresAt } : {}),
      },
      $inc: { resends: 1 },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw new AppError("RATE_LIMITED", "Please wait before requesting a new code");
  }

  return buildStatusResponse(updated);
}

/** Who is calling verify, for a link attempt: the signed-in Account, if any, and whether an expired token was sent. */
export interface LinkCaller {
  account: UserDoc | undefined;
  tokenExpired: boolean;
}

/**
 * POST /auth/telegram/verify. Case (a), a Telegram id already linked to an Account, signs in
 * whatever that Account's status or verification (Task 3 gates business routes, not this).
 * Case (b), an unrecognised Telegram id, only advances the Auth session state — creating the
 * Account from here is a separate ticket's job. A link attempt (`LINK_TELEGRAM`) instead
 * attaches Telegram to `caller`, who must be the Account that started it.
 */
export async function verifyTelegramCode(
  input: TelegramVerifyInput,
  req: Request,
  caller: LinkCaller,
): Promise<{ response: TelegramVerifyResponse; tokens: SessionTokens | null }> {
  const session = await findLiveSession(input.sessionId);
  if (!session) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  // A link attempt belongs to the Account that started it. Anyone else sees the same answer
  // as for an unknown session, before the code is checked, so they can't burn its attempts.
  const isLink = session.purpose === "LINK_TELEGRAM";
  const account = caller.account;
  if (isLink && !account && caller.tokenExpired) {
    // A refreshable 401: the client renews its access token and retries this same request.
    throw new AppError("TOKEN_EXPIRED", "Access token expired");
  }
  if (isLink && (!account || !session.user || !session.user.equals(account._id))) {
    throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
  }

  if (session.status !== "AWAITING_OTP" || !session.otpHash || !session.otpExpiresAt) {
    throw new AppError("OTP_INVALID", "Incorrect code");
  }

  if (session.otpExpiresAt.getTime() < Date.now()) {
    throw new AppError("OTP_EXPIRED", "This code has expired");
  }

  if (!hashesMatch(sha256Hex(input.code), session.otpHash)) {
    // `$inc` is atomic at the document level — unlike a `session.attempts += 1; session.save()`
    // built on a stale in-memory read, two concurrent wrong guesses can't both land as +1.
    const updated = await AuthSession.findOneAndUpdate(
      { _id: session._id },
      { $inc: { attempts: 1 } },
      { returnDocument: "after" },
    );
    if (!updated) {
      // A concurrent guess already reached the limit and destroyed the session first.
      throw new AppError("SESSION_EXPIRED", "This sign-in attempt has expired");
    }
    const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - updated.attempts);
    if (updated.attempts >= MAX_OTP_ATTEMPTS) {
      await AuthSession.deleteOne({ _id: updated._id });
    }
    throw new AppError("OTP_INVALID", "Incorrect code", { attemptsLeft });
  }

  if (isLink && account && session.telegramId != null) {
    return { response: await linkTelegramFromProfile(session, account, session.telegramId), tokens: null };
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

/**
 * A correct code on a link attempt. The caller is already signed in on a verified Account, so
 * Telegram is attached straight away, with no confirmation email and no new Device session.
 */
async function linkTelegramFromProfile(
  session: AuthSessionDoc,
  caller: UserDoc,
  telegramId: number,
): Promise<TelegramVerifyResponse> {
  let linked: UserDoc;
  try {
    linked = await attachTelegram(caller._id, telegramId, session.telegramUsername);
  } catch (err) {
    // The attempt is over either way; a refused link must not leave its code replayable.
    await AuthSession.deleteOne({ _id: session._id });
    throw err;
  }
  session.status = "CONSUMED";
  await session.save();
  return { status: "CONSUMED", user: toUserEntity(linked) };
}
