import nodemailer, { type Transporter } from "nodemailer";

import type { RenderedEmail } from "./emailTemplates.js";
import { TemplatedEmailService } from "./templatedEmailService.js";

export interface SmtpSettings {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_USER: string;
  SMTP_PASS: string;
}

export interface MailSender {
  name: string;
  address: string;
}

/** Brevo over STARTTLS: a plain connection upgraded in place, refused if the upgrade isn't offered. */
export function smtpTransportOptions(settings: SmtpSettings) {
  return {
    host: settings.SMTP_HOST,
    port: settings.SMTP_PORT,
    secure: false,
    requireTLS: true,
    auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASS },
  };
}

export function createSmtpTransport(settings: SmtpSettings): Transporter {
  return nodemailer.createTransport(smtpTransportOptions(settings));
}

export class SmtpEmailService extends TemplatedEmailService {
  constructor(
    private readonly transport: Transporter,
    private readonly sender: MailSender,
  ) {
    super();
  }

  protected async deliver(to: string, _kind: string, email: RenderedEmail): Promise<void> {
    await this.transport.sendMail({
      from: { name: this.sender.name, address: this.sender.address },
      to,
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  }
}
