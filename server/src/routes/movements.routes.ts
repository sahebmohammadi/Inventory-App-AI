import { Router } from "express";
import { movementSchemas } from "@inventory/shared";

import * as movementController from "../controllers/movement.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** The ledger (sub-PRD 04). Who may call each route comes from shared/permissions.ts. */
export const movementsRouter = Router();

movementsRouter.get(
  "/",
  ...authorized("inventory:view"),
  validate(movementSchemas.movementQuerySchema, "query"),
  movementController.list,
);
movementsRouter.get("/authors", ...authorized("inventory:view"), movementController.authors);
movementsRouter.post(
  "/",
  ...authorized("movements:record"),
  requireCsrf,
  validate(movementSchemas.movementCreateSchema),
  movementController.create,
);
