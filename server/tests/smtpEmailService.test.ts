import nodemailer from "nodemailer";
import { describe, expect, it, vi } from "vitest";

import { env } from "../src/config/env.js";
import { devMailUrlFor } from "../src/services/email/devMailUrl.js";
import { createEmailService } from "../src/services/email/index.js";
import { SmtpEmailService, smtpTransportOptions } from "../src/services/email/smtpEmailService.js";

interface JsonMailAddress {
  address: string;
  name: string;
}

interface JsonMail {
  from: JsonMailAddress;
  to: JsonMailAddress[];
  subject: string;
  html: string;
  text: string;
}

describe("SmtpEmailService", () => {
  it("sends from the configured sender with the recipient, subject, and both HTML and plain text containing the link", async () => {
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const sendMailSpy = vi.spyOn(transport, "sendMail");
    const service = new SmtpEmailService(transport, {
      name: "Inventory Manager",
      address: "no-reply@example.com",
    });
    const url = "http://localhost:5173/verify-email?token=abc123";

    await service.sendEmailVerification("person@example.com", { displayName: "Person <x>", url });

    expect(sendMailSpy).toHaveBeenCalledTimes(1);
    const info = (await sendMailSpy.mock.results[0]!.value) as { message: string };
    const mail = JSON.parse(info.message) as JsonMail;

    expect(mail.from).toEqual({ address: "no-reply@example.com", name: "Inventory Manager" });
    expect(mail.to).toEqual([{ address: "person@example.com", name: "" }]);
    expect(mail.subject).toBe("Verify your email");
    expect(mail.html).toContain(url);
    expect(mail.html).toContain("Person &lt;x&gt;");
    expect(mail.text).toContain(url);
    expect(mail.text).toContain("Hi Person <x>,");
    expect(mail.text).not.toMatch(/<(a|p|html)\b/);
  });

  it("connects with STARTTLS required, not implicit TLS, and authenticates from env", () => {
    expect(
      smtpTransportOptions({
        SMTP_HOST: "smtp-relay.brevo.com",
        SMTP_PORT: 587,
        SMTP_USER: "user",
        SMTP_PASS: "pass",
      }),
    ).toEqual({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "user", pass: "pass" },
    });
  });
});

describe("createEmailService", () => {
  it("logs a prominent warning when production runs the console driver", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    createEmailService({ ...env, MAIL_DRIVER: "console", NODE_ENV: "production" });

    expect(warnSpy).toHaveBeenCalled();
    expect(warnSpy.mock.calls.flat().join(" ")).toMatch(/MAIL_DRIVER=console/);
    warnSpy.mockRestore();
  });

  it("stays quiet with the console driver outside production", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    createEmailService({ ...env, MAIL_DRIVER: "console", NODE_ENV: "development" });

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe("devMailUrlFor", () => {
  const url = "http://localhost:5173/verify-email?token=abc";

  it("returns the link only with the console driver outside production", () => {
    expect(devMailUrlFor(url, { MAIL_DRIVER: "console", NODE_ENV: "development" })).toBe(url);
    expect(devMailUrlFor(url, { MAIL_DRIVER: "console", NODE_ENV: "test" })).toBe(url);
    expect(devMailUrlFor(url, { MAIL_DRIVER: "console", NODE_ENV: "production" })).toBeUndefined();
    expect(devMailUrlFor(url, { MAIL_DRIVER: "smtp", NODE_ENV: "development" })).toBeUndefined();
  });
});
