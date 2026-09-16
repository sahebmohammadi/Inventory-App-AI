import type { TelegramSender } from "../../src/services/telegram/telegramSender.js";

export interface CapturedTelegramMessage {
  telegramId: number;
  text: string;
}

/** The TelegramSender test seam — captures resend sends with no network I/O. */
export class CapturingTelegramSender implements TelegramSender {
  readonly sent: CapturedTelegramMessage[] = [];

  async sendMessage(telegramId: number, text: string): Promise<void> {
    this.sent.push({ telegramId, text });
  }
}
