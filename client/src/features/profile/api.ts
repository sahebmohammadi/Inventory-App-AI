import { ROUTES } from "@inventory/shared";
import type {
  CredentialMethod,
  DeviceSessionListResponse,
  ProfilePatchInput,
  SetPasswordInput,
  TelegramSessionStartResponse,
  User,
} from "@inventory/shared";

import { api } from "@/lib/api";

export async function listDeviceSessions(): Promise<DeviceSessionListResponse> {
  const res = await api.get<{ data: DeviceSessionListResponse }>(ROUTES.auth.sessions);
  return res.data.data;
}

/** Sign out everywhere: every Device session, this one included. An empty 204. */
export async function signOutEverywhere(): Promise<void> {
  await api.post(ROUTES.auth.logoutAll);
}

export async function updateProfile(input: ProfilePatchInput): Promise<User> {
  const res = await api.patch<{ data: User }>(ROUTES.auth.profile, input);
  return res.data.data;
}

export async function setPassword(input: SetPasswordInput): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.auth.passwordSet, input);
  return res.data.data;
}

export async function removeCredential(method: CredentialMethod): Promise<User> {
  const res = await api.delete<{ data: User }>(ROUTES.auth.credential(method));
  return res.data.data;
}

export async function startTelegramLink(): Promise<TelegramSessionStartResponse> {
  const res = await api.post<{ data: TelegramSessionStartResponse }>(ROUTES.auth.telegramLinkSession);
  return res.data.data;
}
