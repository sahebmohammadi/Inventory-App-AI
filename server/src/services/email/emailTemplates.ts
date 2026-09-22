import type { Role } from "@inventory/shared";

import type {
  AccountRoleChangedData,
  AccountStatusChangedData,
  EmailVerificationData,
  PasswordResetData,
  TelegramLinkConfirmationData,
} from "./emailService.js";
import { VERIFICATION_TOKEN_TTL_MS } from "../../models/verificationToken.model.js";

function describeDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes % 60 !== 0) return `${minutes} minutes`;
  const hours = minutes / 60;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface EmailContent {
  subject: string;
  heading: string;
  greetingName: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footnote?: string;
}

/** One responsive layout for every message; callers pass plain strings, escaping happens here. */
function renderLayout(content: EmailContent): RenderedEmail {
  const paragraphsHtml = content.paragraphs
    .map((p) => `<p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(p)}</p>`)
    .join("\n");

  const actionHtml = content.action
    ? `<p style="margin:24px 0;">
        <a href="${escapeHtml(content.action.url)}"
           style="display:inline-block;padding:12px 20px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
          ${escapeHtml(content.action.label)}
        </a>
      </p>
      <p style="margin:0 0 16px;font-size:13px;color:#6b7280;word-break:break-all;">
        Or open this link: ${escapeHtml(content.action.url)}
      </p>`
    : "";

  const footnoteHtml = content.footnote
    ? `<p style="margin:16px 0 0;font-size:13px;color:#6b7280;">${escapeHtml(content.footnote)}</p>`
    : "";

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(content.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:8px;padding:32px 24px;">
            <tr>
              <td>
                <h1 style="margin:0 0 16px;font-size:22px;">${escapeHtml(content.heading)}</h1>
                <p style="margin:0 0 16px;line-height:1.5;">Hi ${escapeHtml(content.greetingName)},</p>
                ${paragraphsHtml}
                ${actionHtml}
                ${footnoteHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts = [
    content.heading,
    `Hi ${content.greetingName},`,
    ...content.paragraphs,
    ...(content.action ? [`${content.action.label}: ${content.action.url}`] : []),
    ...(content.footnote ? [content.footnote] : []),
  ];

  return { subject: content.subject, html, text: textParts.join("\n\n") };
}

export function renderEmailVerification(data: EmailVerificationData): RenderedEmail {
  return renderLayout({
    subject: "Verify your email",
    heading: "Verify your email",
    greetingName: data.displayName,
    paragraphs: ["Confirm this address to continue setting up your Inventory Manager account."],
    action: { label: "Verify your email", url: data.url },
    footnote: `This link expires in ${describeDuration(VERIFICATION_TOKEN_TTL_MS.EMAIL_VERIFY)}. If you didn't create an account, ignore this email.`,
  });
}

export function renderPasswordReset(data: PasswordResetData): RenderedEmail {
  return renderLayout({
    subject: "Reset your password",
    heading: "Reset your password",
    greetingName: data.displayName,
    paragraphs: ["Someone asked to reset the password for your Inventory Manager account."],
    action: { label: "Reset your password", url: data.url },
    footnote: `This link expires in ${describeDuration(VERIFICATION_TOKEN_TTL_MS.PASSWORD_RESET)}. If you didn't ask for this, ignore this email.`,
  });
}

export function renderTelegramLinkConfirmation(data: TelegramLinkConfirmationData): RenderedEmail {
  const telegram = data.telegramUsername ? `Telegram (@${data.telegramUsername})` : "Telegram";
  return renderLayout({
    subject: "Confirm Telegram sign-in",
    heading: "Confirm Telegram sign-in",
    greetingName: data.displayName,
    paragraphs: [
      `Attach ${telegram} to your Inventory Manager account so you can sign in with it.`,
    ],
    action: { label: "Confirm Telegram", url: data.url },
    footnote: "If you didn't try to sign in with Telegram, ignore this email — nothing changes.",
  });
}

const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", STAFF: "Staff" };

function statusContent(data: AccountStatusChangedData): { heading: string; paragraphs: string[] } {
  if (data.status === "ACTIVE" && data.previousStatus === "REJECTED") {
    return {
      heading: "Your account has been reinstated",
      paragraphs: ["Your Inventory Manager account has been reinstated. You can sign in again."],
    };
  }
  if (data.status === "ACTIVE") {
    return {
      heading: "Your account has been approved",
      paragraphs: ["Your Inventory Manager account has been approved. You can sign in now."],
    };
  }
  if (data.status === "REJECTED") {
    const reason = data.reason?.trim();
    return {
      heading: "Your account has been rejected",
      paragraphs: [
        "Your Inventory Manager account has been rejected.",
        ...(reason ? [`Reason: ${reason}`] : []),
      ],
    };
  }
  return {
    heading: "Your account status changed",
    paragraphs: ["An administrator changed your Inventory Manager account status."],
  };
}

export function renderAccountStatusChanged(data: AccountStatusChangedData): RenderedEmail {
  const { heading, paragraphs } = statusContent(data);
  return renderLayout({ subject: heading, heading, greetingName: data.displayName, paragraphs });
}

export function renderAccountRoleChanged(data: AccountRoleChangedData): RenderedEmail {
  return renderLayout({
    subject: "Your role has changed",
    heading: "Your role has changed",
    greetingName: data.displayName,
    paragraphs: [`Your Inventory Manager role is now ${ROLE_LABELS[data.role]}.`],
  });
}
