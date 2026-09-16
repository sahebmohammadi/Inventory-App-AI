import type { Request, Response } from "express";
import type { Bot } from "grammy";
import type { Update } from "grammy/types";

import { dispatchWebhookUpdate, verifyWebhookSecret } from "../services/telegram/telegramWebhook.service.js";

const SECRET_HEADER = "x-telegram-bot-api-secret-token";

/** Builds the `POST /telegram/webhook` handler around a specific bot instance and secret. */
export function createWebhookController(bot: Bot, secret: string) {
  return async function webhook(req: Request, res: Response): Promise<void> {
    if (!verifyWebhookSecret(req.header(SECRET_HEADER), secret)) {
      console.warn("Telegram webhook request rejected: missing or invalid secret token");
      res.sendStatus(401);
      return;
    }

    await dispatchWebhookUpdate(bot, req.body as Update);
    res.sendStatus(200);
  };
}
