import { Router } from "express";
import { dashboardSchemas } from "@inventory/shared";

import * as dashboardController from "../controllers/dashboard.controller.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** The read-only reporting surface over the ledger (sub-PRD 05 §2). */
export const dashboardRouter = Router();

dashboardRouter.get(
  "/summary",
  ...authorized("inventory:view"),
  validate(dashboardSchemas.dashboardRangeQuerySchema, "query"),
  dashboardController.summary,
);
dashboardRouter.get(
  "/series",
  ...authorized("inventory:view"),
  validate(dashboardSchemas.dashboardSeriesQuerySchema, "query"),
  dashboardController.series,
);
dashboardRouter.get(
  "/alerts",
  ...authorized("inventory:view"),
  validate(dashboardSchemas.dashboardAlertsQuerySchema, "query"),
  dashboardController.alerts,
);
