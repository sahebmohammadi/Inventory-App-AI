import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  AccountStatusChangedData,
  EmailService,
  EmailVerificationData,
  PasswordResetData,
  TelegramLinkConfirmationData,
} from "./emailService.js";

const MAIL_DIR = path.resolve(process.cwd(), ".mail");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Dev adapter (PRD §3.6): renders minimal HTML, writes one file per message to a git-ignored
 * mail directory, and prints only the file path to stdout — never the URL or a token, so a
 * verification/reset/link secret is never captured in log output.
 */
export class ConsoleEmailService implements EmailService {
  async sendEmailVerification(to: string, data: EmailVerificationData): Promise<void> {
    await this.deliver(
      "email-verification",
      to,
      `<h1>Verify your email</h1>
       <p>Hi ${escapeHtml(data.displayName)},</p>
       <p><a href="${escapeHtml(data.url)}">Verify your email</a></p>`,
    );
  }

  async sendPasswordReset(to: string, data: PasswordResetData): Promise<void> {
    await this.deliver(
      "password-reset",
      to,
      `<h1>Reset your password</h1>
       <p>Hi ${escapeHtml(data.displayName)},</p>
       <p><a href="${escapeHtml(data.url)}">Reset your password</a></p>`,
    );
  }

  async sendTelegramLinkConfirmation(to: string, data: TelegramLinkConfirmationData): Promise<void> {
    await this.deliver(
      "telegram-link-confirmation",
      to,
      `<h1>Confirm Telegram sign-in</h1>
       <p>Hi ${escapeHtml(data.displayName)},</p>
       <p>Attach Telegram${data.telegramUsername ? ` (@${escapeHtml(data.telegramUsername)})` : ""} to your account:</p>
       <p><a href="${escapeHtml(data.url)}">Confirm Telegram</a></p>`,
    );
  }

  async sendAccountStatusChanged(to: string, data: AccountStatusChangedData): Promise<void> {
    await this.deliver(
      "account-status-changed",
      to,
      `<h1>Your account status changed</h1>
       <p>Hi ${escapeHtml(data.displayName)},</p>
       <p>Your account is now: ${escapeHtml(data.status)}</p>
       ${data.reason ? `<p>${escapeHtml(data.reason)}</p>` : ""}`,
    );
  }

  private async deliver(type: string, to: string, bodyHtml: string): Promise<void> {
    await mkdir(MAIL_DIR, { recursive: true });
    const filePath = path.join(MAIL_DIR, `${Date.now()}-${type}.html`);
    const html = `<!doctype html>
<html>
  <body>
    <p>To: ${escapeHtml(to)}</p>
    ${bodyHtml}
  </body>
</html>`;
    await writeFile(filePath, html, "utf8");
    console.log(`[email:console] wrote ${filePath}`);
  }
}
