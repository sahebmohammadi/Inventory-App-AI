import { Bot } from "grammy";

import { env } from "../../config/env.js";

/** Sends a message outside any bot update handler — used to push a resent OTP proactively. */
export interface TelegramSender {
  sendMessage(telegramId: number, text: string): Promise<void>;
}

class BotApiTelegramSender implements TelegramSender {
  private readonly bot = new Bot(env.TELEGRAM_BOT_TOKEN);

  async sendMessage(telegramId: number, text: string): Promise<void> {
    await this.bot.api.sendMessage(telegramId, text);
  }
}

let instance: TelegramSender | undefined;

export function getTelegramSender(): TelegramSender {
  instance ??= new BotApiTelegramSender();
  return instance;
}

/** Test-only seam, mirrors services/email/index.ts — swaps in a capturing implementation. */
export function setTelegramSender(sender: TelegramSender): void {
  instance = sender;
}
