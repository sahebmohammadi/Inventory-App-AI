import express, { type Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { connectDb } from "../src/config/db.js";
import { createTelegramWebhookRouter } from "../src/routes/telegram.routes.js";
import { AuthSession } from "../src/models/authSession.model.js";
import { RateLimitHit } from "../src/models/rateLimitHit.model.js";
import { createTestBot, startUpdate } from "./helpers/telegramBot.js";

const SECRET = "test-webhook-secret";
const SECRET_HEADER = "X-Telegram-Bot-Api-Secret-Token";
const TELEGRAM_ID = 555_000_333;

function buildWebhookApp(bot: ReturnType<typeof createTestBot>["bot"]): Express {
  const app = express();
  app.use(express.json());
  app.use("/api/telegram", createTelegramWebhookRouter(bot, SECRET));
  return app;
}

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  await Promise.all([AuthSession.deleteMany({}), RateLimitHit.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("POST /api/telegram/webhook", () => {
  it("rejects a request with no secret header with 401 and touches the bot for nothing", async () => {
    const { bot, sent } = createTestBot();
    const app = buildWebhookApp(bot);

    const res = await request(app)
      .post("/api/telegram/webhook")
      .send(startUpdate({ fromId: TELEGRAM_ID }));

    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("rejects a request with the wrong secret header with 401", async () => {
    const { bot, sent } = createTestBot();
    const app = buildWebhookApp(bot);

    const res = await request(app)
      .post("/api/telegram/webhook")
      .set(SECRET_HEADER, "not-the-right-secret")
      .send(startUpdate({ fromId: TELEGRAM_ID }));

    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("dispatches a /start <nonce> update through the same handlers as polling once the secret matches", async () => {
    const start = await request(createApp()).post("/api/auth/telegram/session").send();
    const nonce = new URL(start.body.data.deepLink).searchParams.get("start")!;

    const { bot, sent } = createTestBot();
    const app = buildWebhookApp(bot);

    const res = await request(app)
      .post("/api/telegram/webhook")
      .set(SECRET_HEADER, SECRET)
      .send(startUpdate({ fromId: TELEGRAM_ID, username: "webhook_tg", payload: nonce }));

    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toMatch(/\d{6}/);

    const session = await AuthSession.findOne({});
    expect(session!.status).toBe("AWAITING_OTP");
    expect(session!.telegramId).toBe(TELEGRAM_ID);
  });

  it("is not mounted at all in the app's current (polling) configuration", async () => {
    const res = await request(createApp())
      .post("/api/telegram/webhook")
      .set(SECRET_HEADER, SECRET)
      .send({});

    expect(res.status).toBe(404);
  });
});
