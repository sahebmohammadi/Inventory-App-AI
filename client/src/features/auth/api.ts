import { ROUTES } from "@inventory/shared";
import type {
  ChangePasswordInput,
  EmailVerifyInput,
  EmailVerifyResendResponse,
  EmailVerifyResponse,
  LoginInput,
  PasswordResetCheckResponse,
  PasswordResetCompleteInput,
  PasswordResetRequestInput,
  PatchEmailInput,
  PatchEmailResponse,
  RegisterInput,
  RegisterResponse,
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

export async function register(input: RegisterInput): Promise<RegisterResponse> {
  const res = await api.post<{ data: RegisterResponse }>(ROUTES.auth.register, input);
  return res.data.data;
}

export async function login(input: LoginInput): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.auth.login, input);
  return res.data.data;
}

export async function me(): Promise<User> {
  const res = await api.get<{ data: User }>(ROUTES.auth.me, { authProbe: true });
  return res.data.data;
}

export async function logout(): Promise<void> {
  await api.post(ROUTES.auth.logout);
}

export async function changePassword(input: ChangePasswordInput): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.auth.passwordChange, input);
  return res.data.data;
}

/** Re-issues the access token so it carries the Account's current state. */
export async function refreshSession(): Promise<void> {
  await api.post(ROUTES.auth.refresh);
}

/** Always an empty 204, whether or not the email has an Account. */
export async function requestPasswordReset(input: PasswordResetRequestInput): Promise<void> {
  await api.post(ROUTES.auth.passwordResetRequest, input);
}

export async function checkPasswordReset(token: string): Promise<PasswordResetCheckResponse> {
  const res = await api.get<{ data: PasswordResetCheckResponse }>(ROUTES.auth.passwordResetCheck, {
    params: { token },
    skipAuthRefresh: true,
  });
  return res.data.data;
}

export async function completePasswordReset(input: PasswordResetCompleteInput): Promise<void> {
  await api.post(ROUTES.auth.passwordResetComplete, input, { skipAuthRefresh: true });
}

export async function verifyEmail(input: EmailVerifyInput): Promise<EmailVerifyResponse> {
  const res = await api.post<{ data: EmailVerifyResponse }>(ROUTES.auth.emailVerify, input, {
    skipAuthRefresh: true,
  });
  return res.data.data;
}

export async function resendEmailVerification(): Promise<EmailVerifyResendResponse> {
  const res = await api.post<{ data: EmailVerifyResendResponse }>(ROUTES.auth.emailVerifyResend);
  return res.data.data;
}

export async function changeEmail(input: PatchEmailInput): Promise<PatchEmailResponse> {
  const res = await api.patch<{ data: PatchEmailResponse }>(ROUTES.auth.email, input);
  return res.data.data;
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
    { skipAuthRefresh: true },
  );
  return res.data.data;
}
