import { Bot, type BotConfig, type Context } from "grammy";
import { ROUTES } from "@inventory/shared";

import { env } from "../config/env.js";
import { handleTelegramCancel } from "../services/auth/telegramBotCancel.service.js";
import { handleTelegramStart } from "../services/auth/telegramBotStart.service.js";

export const BARE_START_REPLY =
  "To sign in, open the Inventory Manager website, choose \"Sign in with Telegram\", " +
  "and tap the link or scan the QR code shown there.";

/**
 * One set of handlers, transport-agnostic (PRD §3.9): polling and the webhook route both feed
 * updates through `bot.handleUpdate`, so this is the only place bot commands are wired up.
 * `config.botInfo` lets tests skip the network-bound `getMe` call on init.
 */
export function createBot(token: string, config?: BotConfig<Context>): Bot {
  const bot = new Bot(token, config);

  bot.command("start", async (ctx) => {
    if (!ctx.from) return;

    const nonce = ctx.match?.toString().trim();
    if (!nonce) {
      await ctx.reply(BARE_START_REPLY);
      return;
    }

    const { message } = await handleTelegramStart({
      nonce,
      telegramId: ctx.from.id,
      telegramUsername: ctx.from.username,
      firstName: ctx.from.first_name,
      lastName: ctx.from.last_name,
    });

    await ctx.reply(message);
  });

  bot.command("cancel", async (ctx) => {
    if (!ctx.from) return;

    const { message } = await handleTelegramCancel(ctx.from.id);
    await ctx.reply(message);
  });

  return bot;
}

/**
 * Starts long polling after the database is connected. Clears any webhook left registered
 * from a previous webhook-mode deploy first — Telegram refuses to deliver long-poll updates
 * while a webhook is set (PRD §3.9). Startup failures (bad token, a polling conflict during
 * hot reload) are the caller's problem to catch and log — this never swallows an error itself,
 * so `main()` decides how loudly to report it without crashing.
 */
export async function startBotPolling(): Promise<void> {
  if (env.TELEGRAM_MODE !== "polling") return;
  const bot = createBot(env.TELEGRAM_BOT_TOKEN);
  await bot.api.deleteWebhook();
  await bot.start();
}

/**
 * Registers the webhook against `PUBLIC_URL` with the secret token on boot (PRD §3.9),
 * returning the initialized bot for `createApp` to wire the webhook route around — mounting
 * happens in `routes/index.ts` only once a bot instance exists, so the route is never present
 * in polling mode. `init()` fetches `botInfo` once via `getMe` so `handleUpdate` (called once
 * per webhook request) never needs a network round trip of its own.
 */
export async function startBotWebhook(): Promise<Bot | undefined> {
  if (env.TELEGRAM_MODE !== "webhook") return undefined;

  const bot = createBot(env.TELEGRAM_BOT_TOKEN);
  await bot.init();
  await bot.api.setWebhook(`${env.PUBLIC_URL}/api${ROUTES.telegram.webhook}`, {
    secret_token: env.TELEGRAM_WEBHOOK_SECRET,
  });

  return bot;
}
