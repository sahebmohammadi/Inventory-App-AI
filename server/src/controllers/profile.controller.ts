import type { NextFunction, Request, Response } from "express";
import type { CredentialMethod, ProfilePatchInput, SetPasswordInput } from "@inventory/shared";

import { AppError } from "../lib/AppError.js";
import { sendData } from "../lib/response.js";
import { signedInAccount } from "../middleware/requireAuth.js";
import { removeCredential, setPassword as setPasswordService } from "../services/auth/credentials.service.js";
import { listDeviceSessions } from "../services/auth/deviceSessions.service.js";
import { renameAccount } from "../services/auth/profile.service.js";
import { startTelegramLinkSession } from "../services/auth/telegramSession.service.js";
import { revokeAllRefreshTokens } from "../services/auth/sessionRevocation.service.js";
import { clearSessionCookies } from "../services/auth/session.service.js";

function currentJti(req: Request): string {
  if (!req.user) {
    throw new AppError("UNAUTHORIZED", "Authentication required");
  }
  return req.user.jti;
}

export async function sessions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await listDeviceSessions(signedInAccount(req)._id, currentJti(req)), 200);
  } catch (err) {
    next(err);
  }
}

export async function logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // Sign out everywhere: every Device session, the caller's own included.
    await revokeAllRefreshTokens(signedInAccount(req)._id);
    clearSessionCookies(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { displayName } = req.body as ProfilePatchInput;
    sendData(res, await renameAccount(signedInAccount(req)._id, displayName), 200);
  } catch (err) {
    next(err);
  }
}

export async function setPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { password } = req.body as SetPasswordInput;
    sendData(res, await setPasswordService(signedInAccount(req)._id, password), 200);
  } catch (err) {
    next(err);
  }
}

export async function deleteCredential(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const method = req.params.method as CredentialMethod;
    sendData(res, await removeCredential(signedInAccount(req)._id, method), 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramLinkSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await startTelegramLinkSession(signedInAccount(req)), 200);
  } catch (err) {
    next(err);
  }
}
