import { startBotPolling } from "./bot/bot.js";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";

async function main(): Promise<void> {
  await connectDb();

  const app = createApp();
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
