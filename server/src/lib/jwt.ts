import jwt from "jsonwebtoken";

import { env } from "../config/env.js";
import type { AccountStatus, Role } from "@inventory/shared";

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  mustChangePassword: boolean;
  jti: string;
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  family: string;
}

const ACCESS_TOKEN_TTL = "15m";
const REFRESH_TOKEN_TTL = "7d";

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Re-exported so callers can distinguish expiry from a malformed/tampered token. */
export const TokenExpiredError = jwt.TokenExpiredError;
