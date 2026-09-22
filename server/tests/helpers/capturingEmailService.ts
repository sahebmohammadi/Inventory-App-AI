import type {
  AccountRoleChangedData,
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
 * The EmailService test seam (spec's Testing Decisions, seam 2): captures every successful
 * send with no filesystem or network I/O, so tests can read the link straight back out.
 * `failNextSends(n)` makes the next n attempts throw, to drive Dispatch's retry and failure paths.
 */
export class CapturingEmailService implements EmailService {
  readonly emailVerifications: CapturedEmail<EmailVerificationData>[] = [];
  readonly passwordResets: CapturedEmail<PasswordResetData>[] = [];
  readonly telegramLinkConfirmations: CapturedEmail<TelegramLinkConfirmationData>[] = [];
  readonly accountStatusChanges: CapturedEmail<AccountStatusChangedData>[] = [];
  readonly accountRoleChanges: CapturedEmail<AccountRoleChangedData>[] = [];
  attempts = 0;
  private failuresRemaining = 0;

  failNextSends(count: number): void {
    this.failuresRemaining = count;
  }

  async sendEmailVerification(to: string, data: EmailVerificationData): Promise<void> {
    this.attempt();
    this.emailVerifications.push({ to, data });
  }

  async sendPasswordReset(to: string, data: PasswordResetData): Promise<void> {
    this.attempt();
    this.passwordResets.push({ to, data });
  }

  async sendTelegramLinkConfirmation(
    to: string,
    data: TelegramLinkConfirmationData,
  ): Promise<void> {
    this.attempt();
    this.telegramLinkConfirmations.push({ to, data });
  }

  async sendAccountStatusChanged(to: string, data: AccountStatusChangedData): Promise<void> {
    this.attempt();
    this.accountStatusChanges.push({ to, data });
  }

  async sendAccountRoleChanged(to: string, data: AccountRoleChangedData): Promise<void> {
    this.attempt();
    this.accountRoleChanges.push({ to, data });
  }

  private attempt(): void {
    this.attempts += 1;
    if (this.failuresRemaining > 0) {
      this.failuresRemaining -= 1;
      throw new Error("Simulated mail provider outage");
    }
  }
}
