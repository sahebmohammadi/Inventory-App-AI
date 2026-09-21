import { Router } from "express";
import { productSchemas } from "@inventory/shared";

import * as movementController from "../controllers/movement.controller.js";
import * as productController from "../controllers/product.controller.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authorized } from "../middleware/guards.js";
import { validate } from "../middleware/validate.js";

/** Products (sub-PRD 04). Who may call each route comes from shared/permissions.ts. */
export const productsRouter = Router();

productsRouter.get(
  "/",
  ...authorized("inventory:view"),
  validate(productSchemas.productQuerySchema, "query"),
  productController.list,
);
productsRouter.post(
  "/",
  ...authorized("products:edit"),
  requireCsrf,
  validate(productSchemas.productCreateSchema),
  productController.create,
);
// Registered before "/:id" so "bulk" is never read as a product id.
productsRouter.patch(
  "/bulk/supplier",
  ...authorized("products:edit"),
  requireCsrf,
  validate(productSchemas.bulkSupplierAssignSchema),
  productController.bulkSupplier,
);
productsRouter.get("/:id", ...authorized("inventory:view"), productController.get);
productsRouter.patch(
  "/:id",
  ...authorized("products:edit"),
  requireCsrf,
  validate(productSchemas.productUpdateSchema),
  productController.update,
);
productsRouter.post("/:id/archive", ...authorized("products:archive"), requireCsrf, productController.archive);
productsRouter.post("/:id/restore", ...authorized("products:archive"), requireCsrf, productController.restore);
productsRouter.get(
  "/:id/movements",
  ...authorized("inventory:view"),
  validate(productSchemas.productMovementsQuerySchema, "query"),
  movementController.listForProduct,
);
