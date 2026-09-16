import type { Transformer } from "grammy";
import type { Update, UserFromGetMe } from "grammy/types";

import { createBot } from "../../src/bot/bot.js";

export interface SentMessage {
  chatId: number | string;
  text: string;
}

const TEST_BOT_INFO: UserFromGetMe = {
  id: 1,
  is_bot: true,
  first_name: "Inventory Test Bot",
  username: "inventory_test_bot",
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

/**
 * A bot wired exactly like production but with no network calls: `botInfo` skips the
 * `getMe` call on init, and the API transformer intercepts outbound `sendMessage` instead of
 * hitting Telegram. Updates are fed straight into `handleUpdate`, the same entry point both
 * polling and the webhook use, so tests never start the transport (root CLAUDE.md).
 */
type LooseApiCallFn = (
  method: string,
  payload: unknown,
  signal?: AbortSignal,
) => Promise<unknown>;

export function createTestBot() {
  const sent: SentMessage[] = [];
  const bot = createBot("test-token:not-a-real-secret", { botInfo: TEST_BOT_INFO });

  const captureSendMessage = async (
    prev: LooseApiCallFn,
    method: string,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> => {
    if (method === "sendMessage") {
      const p = payload as { chat_id: number | string; text: string };
      sent.push({ chatId: p.chat_id, text: p.text });
      return { ok: true, result: {} };
    }
    return prev(method, payload, signal);
  };

  bot.api.config.use(captureSendMessage as unknown as Transformer);

  return { bot, sent };
}

let nextUpdateId = 1;

export function startUpdate(input: {
  fromId: number;
  username?: string;
  firstName?: string;
  lastName?: string;
  payload?: string;
}): Update {
  const text = input.payload ? `/start ${input.payload}` : "/start";
  return {
    update_id: nextUpdateId++,
    message: {
      message_id: nextUpdateId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: input.fromId, type: "private", first_name: input.firstName ?? "Test" },
      from: {
        id: input.fromId,
        is_bot: false,
        first_name: input.firstName ?? "Test",
        last_name: input.lastName,
        username: input.username,
      },
      text,
      entities: [{ offset: 0, length: "/start".length, type: "bot_command" }],
    },
  };
}

export function cancelUpdate(input: { fromId: number; username?: string; firstName?: string }): Update {
  const text = "/cancel";
  return {
    update_id: nextUpdateId++,
    message: {
      message_id: nextUpdateId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: input.fromId, type: "private", first_name: input.firstName ?? "Test" },
      from: {
        id: input.fromId,
        is_bot: false,
        first_name: input.firstName ?? "Test",
        username: input.username,
      },
      text,
      entities: [{ offset: 0, length: text.length, type: "bot_command" }],
    },
  };
}
