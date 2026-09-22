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

/**
 * Port 465 is TLS from the first byte; 587 is a plain connection upgraded via STARTTLS,
 * refused if the upgrade isn't offered. Either way, credentials never go out in clear.
 */
export function smtpTransportOptions(settings: SmtpSettings) {
  const implicitTls = settings.SMTP_PORT === 465;
  return {
    host: settings.SMTP_HOST,
    port: settings.SMTP_PORT,
    secure: implicitTls,
    requireTLS: !implicitTls,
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
