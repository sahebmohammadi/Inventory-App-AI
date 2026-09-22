import type {
  AccountRoleChangedData,
  AccountStatusChangedData,
  EmailService,
  EmailVerificationData,
  PasswordResetData,
  TelegramLinkConfirmationData,
} from "./emailService.js";
import {
  renderAccountRoleChanged,
  renderAccountStatusChanged,
  renderEmailVerification,
  renderPasswordReset,
  renderTelegramLinkConfirmation,
  type RenderedEmail,
} from "./emailTemplates.js";

/** Renders every message through the shared templates; an adapter only decides how to deliver. */
export abstract class TemplatedEmailService implements EmailService {
  protected abstract deliver(to: string, kind: string, email: RenderedEmail): Promise<void>;

  sendEmailVerification(to: string, data: EmailVerificationData): Promise<void> {
    return this.deliver(to, "email-verification", renderEmailVerification(data));
  }

  sendPasswordReset(to: string, data: PasswordResetData): Promise<void> {
    return this.deliver(to, "password-reset", renderPasswordReset(data));
  }

  sendTelegramLinkConfirmation(to: string, data: TelegramLinkConfirmationData): Promise<void> {
    return this.deliver(to, "telegram-link-confirmation", renderTelegramLinkConfirmation(data));
  }

  sendAccountStatusChanged(to: string, data: AccountStatusChangedData): Promise<void> {
    return this.deliver(to, "account-status-changed", renderAccountStatusChanged(data));
  }

  sendAccountRoleChanged(to: string, data: AccountRoleChangedData): Promise<void> {
    return this.deliver(to, "account-role-changed", renderAccountRoleChanged(data));
  }
}
