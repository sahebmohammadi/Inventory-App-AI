import { Bot, type BotConfig, type Context } from "grammy";

import { env } from "../config/env.js";
import { handleTelegramStart } from "../services/auth/telegramBotStart.service.js";

/**
 * One set of handlers, transport-agnostic (PRD §3.9): polling and the future webhook route
 * both feed updates through `bot.handleUpdate`, so this is the only place `/start <nonce>`
 * is wired up. `config.botInfo` lets tests skip the network-bound `getMe` call on init.
 */
export function createBot(token: string, config?: BotConfig<Context>): Bot {
  const bot = new Bot(token, config);

  bot.command("start", async (ctx) => {
    const nonce = ctx.match?.toString().trim();
    if (!nonce || !ctx.from) return;

    const { message } = await handleTelegramStart({
      nonce,
      telegramId: ctx.from.id,
      telegramUsername: ctx.from.username,
      firstName: ctx.from.first_name,
      lastName: ctx.from.last_name,
    });

    await ctx.reply(message);
  });

  return bot;
}

/**
 * Starts long polling after the database is connected. Startup failures (bad token, a
 * polling conflict during hot reload) are the caller's problem to catch and log — this never
 * swallows an error itself, so `main()` decides how loudly to report it without crashing.
 */
export async function startBotPolling(): Promise<void> {
  if (env.TELEGRAM_MODE !== "polling") return;
  const bot = createBot(env.TELEGRAM_BOT_TOKEN);
  await bot.start();
}
