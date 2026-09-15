import type { Request } from "express";
import jwt from "jsonwebtoken";

import { AppError } from "../../lib/AppError.js";
import { hashesMatch, sha256Hex } from "../../lib/crypto.js";
import { verifyRefreshToken } from "../../lib/jwt.js";
import { RefreshToken } from "../../models/refreshToken.model.js";
import { User } from "../../models/user.model.js";
import { issueSession, type SessionTokens } from "./session.service.js";

function extractRefreshToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.refresh_token as string | undefined;
  if (fromCookie) return fromCookie;
  return req.get("x-refresh-token") ?? undefined;
}

/**
 * Rotation with family-based reuse detection (PRD §3.5): replaying an already-rotated
 * refresh token revokes the whole family and refuses, rather than just this one token.
 */
export async function refreshSession(req: Request): Promise<SessionTokens> {
  const rawToken = extractRefreshToken(req);
  if (!rawToken) {
    throw new AppError("TOKEN_INVALID", "Refresh token missing");
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError("SESSION_EXPIRED", "Session expired");
    }
    throw new AppError("TOKEN_INVALID", "Invalid refresh token");
  }

  const record = await RefreshToken.findOne({ jti: payload.jti });
  if (!record || !hashesMatch(sha256Hex(rawToken), record.tokenHash)) {
    throw new AppError("TOKEN_INVALID", "Invalid refresh token");
  }

  if (record.revokedAt != null) {
    await RefreshToken.updateMany(
      { family: record.family, revokedAt: null },
      { revokedAt: new Date() },
    );
    throw new AppError("TOKEN_INVALID", "Refresh token reuse detected");
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw new AppError("SESSION_EXPIRED", "Session expired");
  }

  const user = await User.findById(record.user);
  if (!user) {
    throw new AppError("TOKEN_INVALID", "Invalid refresh token");
  }

  record.revokedAt = new Date();
  await record.save();

  return issueSession(user, req, { family: record.family });
}

export async function logout(userId: string, jti: string): Promise<void> {
  await RefreshToken.updateOne({ user: userId, jti, revokedAt: null }, { revokedAt: new Date() });
}
