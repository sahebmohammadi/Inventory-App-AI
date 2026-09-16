import { startBotPolling, startBotWebhook } from "./bot/bot.js";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";
import { getEmailService } from "./services/email/index.js";

async function main(): Promise<void> {
  await connectDb();
  // Built eagerly so a misconfigured mail driver is reported at boot, not on the first send.
  getEmailService();

  // Webhook registration has to happen before `createApp` builds the router, so the webhook
  // route is only ever mounted alongside a live, initialized bot (see routes/index.ts).
  let telegramWebhookBot;
  try {
    telegramWebhookBot = await startBotWebhook();
  } catch (err) {
    console.error("Failed to register Telegram webhook:", err);
  }

  const app = createApp({ telegramWebhookBot });
  app.listen(env.PORT, () => {
    console.log(`Server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  try {
    await startBotPolling();
  } catch (err) {
    console.error("Failed to start Telegram bot:", err);
  }
}

main().catch((err: unknown) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
