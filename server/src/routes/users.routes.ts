import { Router, type Request } from "express";
import { userSchemas } from "@inventory/shared";

import * as usersController from "../controllers/users.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { rateLimitByAccount } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";

const ONE_HOUR_MS = 60 * 60 * 1000;

/** Account administration (sub-PRD 02 §4). Who may call each route comes from shared/permissions.ts. */
export const usersRouter = Router();

usersRouter.get(
  "/",
  ...authorized("users:manage"),
  validate(userSchemas.userQuerySchema, "query"),
  usersController.list,
);
usersRouter.patch(
  "/:id",
  ...authorized("users:manage"),
  requireCsrf,
  validate(userSchemas.userPatchSchema),
  usersController.patch,
);
usersRouter.post(
  "/:id/password/temp",
  ...authorized("users:credentials"),
  requireCsrf,
  usersController.temporaryPassword,
);
usersRouter.post(
  "/:id/email/verify-manually",
  ...authorized("users:credentials"),
  requireCsrf,
  usersController.verifyManually,
);
// Shares the target's counter with the self-service resend, so an admin can't flood an inbox either.
usersRouter.post(
  "/:id/email/verify/resend",
  ...authorized("users:credentials"),
  requireCsrf,
  rateLimitByAccount({
    name: "verification-email",
    limit: 3,
    windowMs: ONE_HOUR_MS,
    accountId: (req: Request) => (typeof req.params.id === "string" ? req.params.id : undefined),
  }),
  usersController.resendVerification,
);
usersRouter.delete(
  "/:id/credentials/telegram",
  ...authorized("users:credentials"),
  requireCsrf,
  usersController.unlinkTelegram,
);
