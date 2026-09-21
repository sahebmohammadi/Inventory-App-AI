import { Router } from "express";
import type { Bot } from "grammy";

import { env } from "../config/env.js";
import { adminRouter } from "./admin.routes.js";
import { authRouter } from "./auth.routes.js";
import { categoriesRouter } from "./categories.routes.js";
import { dashboardRouter } from "./dashboard.routes.js";
import { movementsRouter } from "./movements.routes.js";
import { productsRouter } from "./products.routes.js";
import { settingsRouter } from "./settings.routes.js";
import { suppliersRouter } from "./suppliers.routes.js";
import { createTelegramWebhookRouter } from "./telegram.routes.js";
import { usersRouter } from "./users.routes.js";

/**
 * Aggregates every domain router. `telegramWebhookBot` is only present in webhook mode
 * (set up by `startBotWebhook` before `createApp` is called) — in polling mode the telegram
 * route is not mounted at all, matching PRD §3.9.
 */
export function buildRouter(telegramWebhookBot?: Bot): Router {
  const router = Router();

  router.use("/auth", authRouter);
  router.use("/users", usersRouter);
  router.use("/admin", adminRouter);
  router.use("/categories", categoriesRouter);
  router.use("/suppliers", suppliersRouter);
  router.use("/products", productsRouter);
  router.use("/movements", movementsRouter);
  router.use("/settings", settingsRouter);
  router.use("/dashboard", dashboardRouter);

  if (telegramWebhookBot) {
    router.use("/telegram", createTelegramWebhookRouter(telegramWebhookBot, env.TELEGRAM_WEBHOOK_SECRET));
  }

  return router;
}
