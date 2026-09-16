import { Router } from "express";
import { authSchemas } from "@inventory/shared";

import * as authController from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireCsrf } from "../middleware/csrf.js";
import { validate } from "../middleware/validate.js";

export const authRouter = Router();

authRouter.post("/register", validate(authSchemas.registerSchema), authController.register);
authRouter.post("/login", validate(authSchemas.loginSchema), authController.login);
authRouter.post(
  "/password/change",
  requireAuth,
  requireCsrf,
  validate(authSchemas.changePasswordSchema),
  authController.changePassword,
);
authRouter.post("/refresh", authController.refresh);
authRouter.post("/logout", requireAuth, requireCsrf, authController.logout);
authRouter.get("/me", requireAuth, authController.me);

// Public, pre-session routes (PRD §3.10) — no requireAuth, no CSRF.
authRouter.post("/telegram/session", authController.telegramSessionStart);
authRouter.get("/telegram/session/:id", authController.telegramSessionStatus);
authRouter.post(
  "/telegram/verify",
  validate(authSchemas.telegramVerifySchema),
  authController.telegramVerify,
);
authRouter.post(
  "/telegram/complete",
  validate(authSchemas.telegramCompleteSchema),
  authController.telegramComplete,
);
authRouter.post(
  "/telegram/resend",
  validate(authSchemas.telegramResendSchema),
  authController.telegramResend,
);
authRouter.post(
  "/telegram/link/confirm",
  validate(authSchemas.telegramLinkConfirmSchema),
  authController.telegramLinkConfirm,
);
