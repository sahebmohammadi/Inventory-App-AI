import { fileURLToPath } from "node:url";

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

const clientDistDir = fileURLToPath(new URL("../../client/dist", import.meta.url));

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const isProd = env.NODE_ENV === "production";

  // Production runs behind one reverse proxy (Render); without this every request shares the
  // proxy's IP and the per-IP rate limits collapse into one bucket. Off elsewhere, where a
  // client could otherwise spoof X-Forwarded-For.
  if (isProd) app.set("trust proxy", 1);

  // Product imageUrl is any external URL, so images must load from any HTTPS origin.
  // Helmet's default upgrade-insecure-requests upgrades plain-http image URLs to https.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { "img-src": ["'self'", "data:", "https:"] },
      },
    }),
  );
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

  // In production the API also serves the built SPA from the same origin, which the
  // SameSite=strict refresh cookie depends on. Unknown non-/api GETs fall back to index.html
  // so client-side routes survive a reload; unmatched /api paths still 404 below.
  if (isProd) {
    app.use(express.static(clientDistDir));
    app.use((req, res, next) => {
      const isApiPath = req.path === "/api" || req.path.startsWith("/api/");
      if (req.method !== "GET" || isApiPath) return next();
      res.sendFile("index.html", { root: clientDistDir });
    });
  }

  // No route matched under /api (or outside it) — surface as a proper ErrorEnvelope,
  // never Express's default HTML 404 page.
  app.use((_req, _res, next) => {
    next(new AppError("NOT_FOUND", "Not found"));
  });

  app.use(errorHandler);

  return app;
}
