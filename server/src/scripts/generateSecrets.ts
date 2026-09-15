import { randomTokenHex } from "../lib/crypto.js";

// Hex, not base64: Telegram's webhook secret_token only accepts A-Z a-z 0-9 _ -.
const GENERATED_SECRET_KEYS = ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "TELEGRAM_WEBHOOK_SECRET"];

for (const key of GENERATED_SECRET_KEYS) {
  console.log(`${key}=${randomTokenHex(32)}`);
}
