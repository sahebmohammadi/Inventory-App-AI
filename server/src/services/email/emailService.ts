import type { AccountStatus } from "@inventory/shared";

export interface EmailVerificationData {
  displayName: string;
  url: string;
}

export interface PasswordResetData {
  displayName: string;
  url: string;
}

export interface TelegramLinkConfirmationData {
  displayName: string;
  url: string;
  telegramUsername?: string;
}

export interface AccountStatusChangedData {
  displayName: string;
  status: AccountStatus;
  reason?: string;
}

/** PRD §3.6 — one interface, selected by `MAIL_DRIVER`. Never call an adapter directly. */
export interface EmailService {
  sendEmailVerification(to: string, data: EmailVerificationData): Promise<void>;
  sendPasswordReset(to: string, data: PasswordResetData): Promise<void>;
  sendTelegramLinkConfirmation(to: string, data: TelegramLinkConfirmationData): Promise<void>;
  sendAccountStatusChanged(to: string, data: AccountStatusChangedData): Promise<void>;
}
