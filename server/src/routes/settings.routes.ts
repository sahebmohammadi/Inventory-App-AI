import { Router } from "express";
import { settingsSchemas } from "@inventory/shared";

import * as settingsController from "../controllers/settings.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** Settings (sub-PRD 05 §3). Everyone reads them — badges and money need them — only admins edit. */
export const settingsRouter = Router();

settingsRouter.get("/", ...authorized("inventory:view"), settingsController.get);
settingsRouter.patch(
  "/",
  ...authorized("settings:edit"),
  requireCsrf,
  validate(settingsSchemas.settingsPatchSchema),
  settingsController.update,
);
