export const meQueryKey = ["auth", "me"] as const;

export function telegramSessionQueryKey(sessionId: string | undefined) {
  return ["auth", "telegram-session", sessionId] as const;
}
