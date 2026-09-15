import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

import { env } from "../../config/env.js";
import { randomTokenHex, sha256Hex } from "../../lib/crypto.js";
import { REFRESH_TOKEN_TTL_MS, signAccessToken, signRefreshToken } from "../../lib/jwt.js";
import { RefreshToken } from "../../models/refreshToken.model.js";
import type { UserDoc } from "../../models/user.model.js";

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_MAX_AGE_MS = REFRESH_TOKEN_TTL_MS;
const isProd = env.NODE_ENV === "production";

/**
 * The single place a session is issued (PRD §3.5) — password login, refresh rotation, and
 * (later) Telegram OTP verification all call this. `opts.family` is passed only on a
 * refresh rotation, so the new jti stays linked to the original login's family.
 */
export async function issueSession(
  user: UserDoc,
  req: Request,
  opts?: { family?: string },
): Promise<SessionTokens> {
  const jti = randomUUID();
  const family = opts?.family ?? jti;

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    mustChangePassword: user.mustChangePassword,
    jti,
  });

  const refreshToken = signRefreshToken({ sub: user._id.toString(), jti, family });

  await RefreshToken.create({
    user: user._id,
    jti,
    family,
    tokenHash: sha256Hex(refreshToken),
    userAgent: req.get("user-agent"),
    ip: req.ip,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_MS),
    revokedAt: null,
  });

  const csrfToken = randomTokenHex(32);

  return { accessToken, refreshToken, csrfToken };
}

/** Cookies exactly per PRD §3.5; headers mirrored for non-browser clients. */
export function applySessionCookies(res: Response, tokens: SessionTokens): void {
  res.cookie("access_token", tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE_MS,
  });
  res.cookie("refresh_token", tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/api/auth",
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  });
  res.cookie("csrf_token", tokens.csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  });

  res.set("X-Access-Token", tokens.accessToken);
  res.set("X-Refresh-Token", tokens.refreshToken);
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie("access_token", { path: "/" });
  res.clearCookie("refresh_token", { path: "/api/auth" });
  res.clearCookie("csrf_token", { path: "/" });
}
