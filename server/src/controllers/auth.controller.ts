import type { NextFunction, Request, Response } from "express";
import type { ChangePasswordInput, LoginInput, RegisterInput } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { loginWithPassword } from "../services/auth/login.service.js";
import { changePassword as changePasswordService } from "../services/auth/password.service.js";
import { registerWithPassword } from "../services/auth/register.service.js";
import { logout as logoutService, refreshSession } from "../services/auth/refresh.service.js";
import { applySessionCookies, clearSessionCookies } from "../services/auth/session.service.js";
import { toUserEntity } from "../services/auth/user.mapper.js";
import { User } from "../models/user.model.js";
import { AppError } from "../lib/AppError.js";

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // `validate(registerSchema)` already ran; req.body is a parsed RegisterInput.
    const { user, tokens } = await registerWithPassword(req.body as RegisterInput, req);
    applySessionCookies(res, tokens);
    sendData(res, user, 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { user, tokens } = await loginWithPassword(req.body as LoginInput, req);
    applySessionCookies(res, tokens);
    sendData(res, user, 200);
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    const user = await changePasswordService(
      req.user.sub,
      req.user.jti,
      req.body as ChangePasswordInput,
    );
    sendData(res, user, 200);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tokens = await refreshSession(req);
    applySessionCookies(res, tokens);
    // A 204 can't carry the mandated envelope body, so this is 200 + a trivial payload.
    sendData(res, { refreshed: true }, 200);
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    await logoutService(req.user.sub, req.user.jti);
    clearSessionCookies(res);
    sendData(res, { loggedOut: true }, 200);
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    const user = await User.findById(req.user.sub);
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    sendData(res, toUserEntity(user), 200);
  } catch (err) {
    next(err);
  }
}
