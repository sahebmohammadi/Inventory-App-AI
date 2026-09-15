import type {
  AccountStatusChangedData,
  EmailService,
  EmailVerificationData,
  PasswordResetData,
  TelegramLinkConfirmationData,
} from "../../src/services/email/emailService.js";

export interface CapturedEmail<T> {
  to: string;
  data: T;
}

/**
 * The EmailService test seam (spec's Testing Decisions, seam 3): captures every send with no
 * filesystem or network I/O, so tests can read the verification/link URL straight back out.
 */
export class CapturingEmailService implements EmailService {
  readonly emailVerifications: CapturedEmail<EmailVerificationData>[] = [];
  readonly passwordResets: CapturedEmail<PasswordResetData>[] = [];
  readonly telegramLinkConfirmations: CapturedEmail<TelegramLinkConfirmationData>[] = [];
  readonly accountStatusChanges: CapturedEmail<AccountStatusChangedData>[] = [];

  async sendEmailVerification(to: string, data: EmailVerificationData): Promise<void> {
    this.emailVerifications.push({ to, data });
  }

  async sendPasswordReset(to: string, data: PasswordResetData): Promise<void> {
    this.passwordResets.push({ to, data });
  }

  async sendTelegramLinkConfirmation(to: string, data: TelegramLinkConfirmationData): Promise<void> {
    this.telegramLinkConfirmations.push({ to, data });
  }

  async sendAccountStatusChanged(to: string, data: AccountStatusChangedData): Promise<void> {
    this.accountStatusChanges.push({ to, data });
  }
}
