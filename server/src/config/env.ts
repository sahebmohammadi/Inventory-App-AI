import { config } from "dotenv";
import { z } from "zod";

// .env.<NODE_ENV> wins; plain .env is an optional shared fallback. Tests reuse the development file.
// dotenv never overrides a set var, so real environment variables (e.g. on Render) beat all of these.
const mode = process.env.NODE_ENV ?? "development";
config({
  path: [`.env.${mode}`, ".env", ...(mode === "test" ? [".env.development"] : [])],
  quiet: true,
});

/** dotenv parses an unset `KEY=` line as `""`, not undefined — treat both as absent. */
const optionalString = () =>
  z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional());
const optionalPort = () =>
  z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional());

/**
 * Sub-PRD 06 §4 — the full env surface. Validated once at boot; the process exits on a
 * missing or malformed value rather than booting into a half-configured state.
 */
const envSchema = z
  .object({
    MONGODB_URI: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    APP_URL: z.string().url(),
    CLIENT_ORIGIN: z.string().url(),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),

    TELEGRAM_BOT_TOKEN: z.string().min(1),
    TELEGRAM_BOT_USERNAME: z.string().min(1),
    TELEGRAM_MODE: z.enum(["polling", "webhook"]).default("polling"),
    TELEGRAM_WEBHOOK_SECRET: z.string().min(1),
    PUBLIC_URL: z.string().url(),

    MAIL_DRIVER: z.enum(["console", "smtp"]).default("console"),
    SMTP_HOST: optionalString(),
    SMTP_PORT: optionalPort(),
    SMTP_USER: optionalString(),
    SMTP_PASS: optionalString(),
    MAIL_FROM: z.string().email(),
    MAIL_FROM_NAME: z.string().min(1),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_DRIVER !== "smtp") return;
    for (const key of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"] as const) {
      if (env[key] === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when MAIL_DRIVER=smtp`,
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
