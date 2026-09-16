import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Bot } from "grammy";

import { env } from "./config/env.js";
import { AppError } from "./lib/AppError.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { buildRouter } from "./routes/index.js";

export interface CreateAppOptions {
  /** The registered webhook bot, present only when booting in webhook mode. */
  telegramWebhookBot?: Bot;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
      exposedHeaders: ["X-Access-Token", "X-Refresh-Token"],
    }),
  );
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api", buildRouter(options.telegramWebhookBot));

  // No route matched under /api (or outside it) — surface as a proper ErrorEnvelope,
  // never Express's default HTML 404 page.
  app.use((_req, _res, next) => {
    next(new AppError("NOT_FOUND", "Not found"));
  });

  app.use(errorHandler);

  return app;
}
