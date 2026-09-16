import { Router } from "express";
import type { Bot } from "grammy";

import { createWebhookController } from "../controllers/telegram.controller.js";

/**
 * `POST /telegram/webhook`. Takes the live bot instance and secret as parameters so this route
 * can be exercised directly in tests with a fake bot, with no real webhook registration or
 * network call involved.
 */
export function createTelegramWebhookRouter(bot: Bot, secret: string): Router {
  const telegramRouter = Router();
  telegramRouter.post("/webhook", createWebhookController(bot, secret));
  return telegramRouter;
}
