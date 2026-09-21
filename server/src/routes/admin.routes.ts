import { Router } from "express";

import * as reconcileController from "../controllers/reconcile.controller.js";
import { authorized } from "../middleware/guards.js";

/** Admin-only maintenance routes. Who may call each comes from shared/permissions.ts. */
export const adminRouter = Router();

adminRouter.get("/reconcile", ...authorized("stock:reconcile"), reconcileController.run);
