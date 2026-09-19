import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import type {
  ChangePasswordInput,
  EmailVerifyInput,
  LoginInput,
  PasswordResetCheckResponse,
  PasswordResetCompleteInput,
  PasswordResetRequestInput,
  PatchEmailInput,
  RegisterInput,
  TelegramCompleteInput,
  TelegramLinkConfirmInput,
  TelegramResendInput,
  TelegramVerifyInput,
} from "@inventory/shared";
import type { authSchemas } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import {
  changeUnverifiedEmail,
  resendEmailVerification as resendEmailVerificationService,
  verifyEmail as verifyEmailService,
} from "../services/auth/emailVerification.service.js";
import { loginWithPassword } from "../services/auth/login.service.js";
import { changePassword as changePasswordService } from "../services/auth/password.service.js";
import {
  checkPasswordResetToken,
  completePasswordReset,
  consumePasswordResetEmailLimit,
  continuePasswordResetRequest,
} from "../services/auth/passwordReset.service.js";
import { registerWithPassword } from "../services/auth/register.service.js";
import { logout as logoutService, refreshSession } from "../services/auth/refresh.service.js";
import { applySessionCookies, clearSessionCookies } from "../services/auth/session.service.js";
import { completeTelegramProfile } from "../services/auth/telegramComplete.service.js";
import { confirmTelegramLink } from "../services/auth/telegramLinkConfirm.service.js";
import {
  getTelegramSessionStatus,
  resendTelegramCode,
  startTelegramSession,
  verifyTelegramCode,
} from "../services/auth/telegramSession.service.js";
import { toUserEntity } from "../services/auth/user.mapper.js";
import { User } from "../models/user.model.js";
import { AppError } from "../lib/AppError.js";

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // `validate(registerSchema)` already ran; req.body is a parsed RegisterInput.
    const { response, tokens } = await registerWithPassword(req.body as RegisterInput, req);
    applySessionCookies(res, tokens);
    sendData(res, response, 201);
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

export async function telegramSessionStart(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await startTelegramSession();
    sendData(res, session, 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramSessionStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await getTelegramSessionStatus(String(req.params.id));
    sendData(res, status, 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramVerify(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { response, tokens } = await verifyTelegramCode(
      req.body as TelegramVerifyInput,
      req,
      { account: req.account, tokenExpired: req.callerTokenExpired === true },
    );
    if (tokens) {
      applySessionCookies(res, tokens);
    }
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramResend(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = await resendTelegramCode(req.body as TelegramResendInput);
    sendData(res, status, 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramComplete(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { response, tokens } = await completeTelegramProfile(req.body as TelegramCompleteInput, req);
    if (tokens) {
      applySessionCookies(res, tokens);
    }
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function telegramLinkConfirm(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const response = await confirmTelegramLink((req.body as TelegramLinkConfirmInput).token);
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const response = await verifyEmailService((req.body as EmailVerifyInput).token);
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function resendEmailVerification(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    const response = await resendEmailVerificationService(req.user.sub);
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function changeEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("UNAUTHORIZED", "Authentication required");
    }
    const response = await changeUnverifiedEmail(req.user.sub, (req.body as PatchEmailInput).email);
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function requestPasswordReset(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { email } = req.body as PasswordResetRequestInput;
    await consumePasswordResetEmailLimit(email);
    // Respond before any Account lookup, so a real and an unknown email look identical.
    res.status(204).end();
    continuePasswordResetRequest(email);
  } catch (err) {
    next(err);
  }
}

export async function checkPasswordReset(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { token } = req.query as z.infer<typeof authSchemas.passwordResetCheckQuerySchema>;
    await checkPasswordResetToken(token);
    const response: PasswordResetCheckResponse = { valid: true };
    sendData(res, response, 200);
  } catch (err) {
    next(err);
  }
}

export async function completePasswordResetRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { token, newPassword } = req.body as PasswordResetCompleteInput;
    await completePasswordReset(token, newPassword, req.ip);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
