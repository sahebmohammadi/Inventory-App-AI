import { Router } from "express";
import { supplierSchemas } from "@inventory/shared";

import * as supplierController from "../controllers/supplier.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** Suppliers (sub-PRD 03). Who may call each route comes from shared/permissions.ts. */
export const suppliersRouter = Router();

suppliersRouter.get(
  "/",
  ...authorized("inventory:view"),
  validate(supplierSchemas.supplierQuerySchema, "query"),
  supplierController.list,
);
suppliersRouter.post(
  "/",
  ...authorized("catalog:edit"),
  requireCsrf,
  validate(supplierSchemas.supplierCreateSchema),
  supplierController.create,
);
suppliersRouter.patch(
  "/:id",
  ...authorized("catalog:edit"),
  requireCsrf,
  validate(supplierSchemas.supplierUpdateSchema),
  supplierController.update,
);
suppliersRouter.delete("/:id", ...authorized("catalog:delete"), requireCsrf, supplierController.remove);
