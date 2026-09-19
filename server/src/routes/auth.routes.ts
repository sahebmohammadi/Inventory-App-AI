import { Router } from "express";
import { z } from "zod";
import { authSchemas } from "@inventory/shared";

import * as authController from "../controllers/auth.controller.js";
import * as profileController from "../controllers/profile.controller.js";
import { authorized } from "../middleware/guards.js";
import { identifyCaller, requireAuth } from "../middleware/requireAuth.js";
import { requireCsrf } from "../middleware/csrf.js";
import { rateLimitByAccount, rateLimitByIp } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

export const authRouter = Router();

authRouter.post(
  "/register",
  rateLimitByIp({ name: "register", limit: 5, windowMs: ONE_HOUR_MS }),
  validate(authSchemas.registerSchema),
  authController.register,
);
// The per-IP limit sits on top of the per-Account lockout inside the login service.
authRouter.post(
  "/login",
  rateLimitByIp({ name: "login", limit: 10, windowMs: FIFTEEN_MINUTES_MS }),
  validate(authSchemas.loginSchema),
  authController.login,
);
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
authRouter.post(
  "/telegram/session",
  rateLimitByIp({ name: "telegram-session", limit: 10, windowMs: FIFTEEN_MINUTES_MS }),
  authController.telegramSessionStart,
);
authRouter.get("/telegram/session/:id", authController.telegramSessionStatus);
// Public for sign-in; a link attempt also needs its signed-in owner, identified if present.
authRouter.post(
  "/telegram/verify",
  rateLimitByIp({ name: "telegram-verify", limit: 10, windowMs: FIFTEEN_MINUTES_MS }),
  identifyCaller,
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
// The emailed token is the proof, so this works from any device with no session.
authRouter.post(
  "/email/verify",
  validate(authSchemas.emailVerifySchema),
  authController.verifyEmail,
);

// Resend and change email share one per-Account counter so neither can flood an inbox.
const verificationEmailLimit = rateLimitByAccount({
  name: "verification-email",
  limit: 3,
  windowMs: ONE_HOUR_MS,
});
authRouter.post(
  "/email/verify/resend",
  requireAuth,
  requireCsrf,
  verificationEmailLimit,
  authController.resendEmailVerification,
);
authRouter.patch(
  "/email",
  requireAuth,
  requireCsrf,
  verificationEmailLimit,
  validate(authSchemas.patchEmailSchema),
  authController.changeEmail,
);

// Password reset (PRD §3.4) — public; the emailed token is the proof.
authRouter.post(
  "/password/reset/request",
  rateLimitByIp({ name: "password-reset", limit: 5, windowMs: ONE_HOUR_MS }),
  validate(authSchemas.passwordResetRequestSchema),
  authController.requestPasswordReset,
);
authRouter.get(
  "/password/reset/check",
  validate(authSchemas.passwordResetCheckQuerySchema, "query"),
  authController.checkPasswordReset,
);
authRouter.post(
  "/password/reset/complete",
  validate(authSchemas.passwordResetCompleteSchema),
  authController.completePasswordResetRequest,
);

// Profile (PRD §7.7): only an Account with no Gate reaches these.
const self = authorized("account:self");
const credentialParamsSchema = z.object({ method: authSchemas.credentialMethodSchema });

authRouter.get("/sessions", ...self, profileController.sessions);
authRouter.post("/logout-all", ...self, requireCsrf, profileController.logoutAll);
authRouter.patch(
  "/profile",
  ...self,
  requireCsrf,
  validate(authSchemas.profilePatchSchema),
  profileController.updateProfile,
);
authRouter.post(
  "/password/set",
  ...self,
  requireCsrf,
  validate(authSchemas.setPasswordSchema),
  profileController.setPassword,
);
authRouter.delete(
  "/credentials/:method",
  ...self,
  requireCsrf,
  validate(credentialParamsSchema, "params"),
  profileController.deleteCredential,
);
authRouter.post(
  "/telegram/link/session",
  ...self,
  requireCsrf,
  rateLimitByAccount({ name: "telegram-link", limit: 10, windowMs: FIFTEEN_MINUTES_MS }),
  profileController.telegramLinkSession,
);
