export const meQueryKey = ["auth", "me"] as const;

export function telegramSessionQueryKey(sessionId: string | undefined) {
  return ["auth", "telegram-session", sessionId] as const;
}

export function passwordResetCheckQueryKey(token: string) {
  return ["auth", "password-reset-check", token] as const;
}
