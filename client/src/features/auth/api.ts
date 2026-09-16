import { ROUTES } from "@inventory/shared";
import type {
  LoginInput,
  RegisterInput,
  TelegramCompleteInput,
  TelegramCompleteResponse,
  TelegramLinkConfirmInput,
  TelegramLinkConfirmResponse,
  TelegramResendInput,
  TelegramSessionStartResponse,
  TelegramSessionStatusResponse,
  TelegramVerifyInput,
  TelegramVerifyResponse,
  User,
} from "@inventory/shared";

import { api } from "@/lib/api";

export async function register(input: RegisterInput): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.auth.register, input);
  return res.data.data;
}

export async function login(input: LoginInput): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.auth.login, input);
  return res.data.data;
}

export async function me(): Promise<User> {
  const res = await api.get<{ data: User }>(ROUTES.auth.me);
  return res.data.data;
}

export async function logout(): Promise<void> {
  await api.post(ROUTES.auth.logout);
}

export async function startTelegramSession(): Promise<TelegramSessionStartResponse> {
  const res = await api.post<{ data: TelegramSessionStartResponse }>(ROUTES.auth.telegramSession);
  return res.data.data;
}

export async function getTelegramSessionStatus(
  sessionId: string,
): Promise<TelegramSessionStatusResponse> {
  const res = await api.get<{ data: TelegramSessionStatusResponse }>(
    ROUTES.auth.telegramSessionStatus(sessionId),
  );
  return res.data.data;
}

export async function verifyTelegramCode(
  input: TelegramVerifyInput,
): Promise<TelegramVerifyResponse> {
  const res = await api.post<{ data: TelegramVerifyResponse }>(ROUTES.auth.telegramVerify, input);
  return res.data.data;
}

export async function resendTelegramCode(
  input: TelegramResendInput,
): Promise<TelegramSessionStatusResponse> {
  const res = await api.post<{ data: TelegramSessionStatusResponse }>(
    ROUTES.auth.telegramResend,
    input,
  );
  return res.data.data;
}

export async function completeTelegramProfile(
  input: TelegramCompleteInput,
): Promise<TelegramCompleteResponse> {
  const res = await api.post<{ data: TelegramCompleteResponse }>(
    ROUTES.auth.telegramComplete,
    input,
  );
  return res.data.data;
}

export async function confirmTelegramLink(
  input: TelegramLinkConfirmInput,
): Promise<TelegramLinkConfirmResponse> {
  const res = await api.post<{ data: TelegramLinkConfirmResponse }>(
    ROUTES.auth.telegramLinkConfirm,
    input,
  );
  return res.data.data;
}
