import { env } from "../../config/env.js";
import { ConsoleEmailService } from "./consoleEmailService.js";
import type { EmailService } from "./emailService.js";
import { SmtpEmailService, createSmtpTransport } from "./smtpEmailService.js";

export type { EmailService } from "./emailService.js";

type EmailServiceSettings = Pick<
  typeof env,
  | "MAIL_DRIVER"
  | "NODE_ENV"
  | "SMTP_HOST"
  | "SMTP_PORT"
  | "SMTP_USER"
  | "SMTP_PASS"
  | "MAIL_FROM"
  | "MAIL_FROM_NAME"
>;

export function createEmailService(settings: EmailServiceSettings): EmailService {
  if (settings.MAIL_DRIVER === "console") {
    if (settings.NODE_ENV === "production") {
      console.warn(
        [
          "",
          "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
          "!! WARNING: MAIL_DRIVER=console in production.                      !!",
          "!! No email will be delivered — messages are written to local disk. !!",
          "!! Set MAIL_DRIVER=smtp with SMTP_* credentials.                    !!",
          "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
          "",
        ].join("\n"),
      );
    }
    return new ConsoleEmailService();
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = settings;
  // Unreachable after env.ts's MAIL_DRIVER=smtp refinement; narrows the optional SMTP_* types.
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("MAIL_DRIVER=smtp requires SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS");
  }
  return new SmtpEmailService(createSmtpTransport({ SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS }), {
    name: settings.MAIL_FROM_NAME,
    address: settings.MAIL_FROM,
  });
}

let instance: EmailService | undefined;

/** Adapters are reached only through Dispatch (./emailDispatch.ts); nothing else should call this. */
export function getEmailService(): EmailService {
  instance ??= createEmailService(env);
  return instance;
}

/** Test-only seam (spec's Testing Decisions, seam 2) — swaps in a capturing implementation. */
export function setEmailService(service: EmailService): void {
  instance = service;
}
