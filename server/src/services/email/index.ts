import { env } from "../../config/env.js";
import { ConsoleEmailService } from "./consoleEmailService.js";
import type { EmailService } from "./emailService.js";

export type { EmailService } from "./emailService.js";

function createEmailService(): EmailService {
  if (env.MAIL_DRIVER === "console") {
    return new ConsoleEmailService();
  }
  // The smtp adapter (Brevo, retry/backoff) lands in Task 1c.
  throw new Error(`Email driver "${env.MAIL_DRIVER}" is not implemented yet`);
}

let instance: EmailService | undefined;

export function getEmailService(): EmailService {
  instance ??= createEmailService();
  return instance;
}

/** Test-only seam (spec's Testing Decisions, seam 3) — swaps in a capturing implementation. */
export function setEmailService(service: EmailService): void {
  instance = service;
}
