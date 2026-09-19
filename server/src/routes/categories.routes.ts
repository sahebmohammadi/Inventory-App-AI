import { Router } from "express";
import { categorySchemas } from "@inventory/shared";

import * as categoryController from "../controllers/category.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** Categories (sub-PRD 03). Who may call each route comes from shared/permissions.ts. */
export const categoriesRouter = Router();

categoriesRouter.get(
  "/",
  ...authorized("inventory:view"),
  validate(categorySchemas.categoryQuerySchema, "query"),
  categoryController.list,
);
categoriesRouter.post(
  "/",
  ...authorized("catalog:edit"),
  requireCsrf,
  validate(categorySchemas.categoryCreateSchema),
  categoryController.create,
);
categoriesRouter.patch(
  "/:id",
  ...authorized("catalog:edit"),
  requireCsrf,
  validate(categorySchemas.categoryUpdateSchema),
  categoryController.update,
);
categoriesRouter.delete("/:id", ...authorized("catalog:delete"), requireCsrf, categoryController.remove);
