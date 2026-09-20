import { ROUTES } from "@inventory/shared";
import type {
  EmailVerifyResendResponse,
  PageMeta,
  TempPasswordResponse,
  User,
  UserPatchInput,
  UserQuery,
} from "@inventory/shared";

import { api } from "@/lib/api";

export interface UserPage {
  users: User[];
  meta: PageMeta;
}

/** Only the parameters a caller sets; the server fills in the defaults (newest first, 20 a page). */
export type UserListParams = Partial<UserQuery>;

export async function listUsers(params: UserListParams): Promise<UserPage> {
  const res = await api.get<{ data: User[]; meta: PageMeta }>(ROUTES.users.list, { params });
  return { users: res.data.data, meta: res.data.meta };
}

/** Approve, reject, reinstate, change role — one endpoint for every status and role change. */
export async function patchUser(id: string, input: UserPatchInput): Promise<User> {
  const res = await api.patch<{ data: User }>(ROUTES.users.byId(id), input);
  return res.data.data;
}

/** The plaintext comes back exactly once. It is never stored, toasted, or logged. */
export async function issueTempPassword(id: string): Promise<TempPasswordResponse> {
  const res = await api.post<{ data: TempPasswordResponse }>(ROUTES.users.passwordTemp(id));
  return res.data.data;
}

export async function verifyManually(id: string): Promise<User> {
  const res = await api.post<{ data: User }>(ROUTES.users.verifyManually(id));
  return res.data.data;
}

export async function resendVerification(id: string): Promise<EmailVerifyResendResponse> {
  const res = await api.post<{ data: EmailVerifyResendResponse }>(ROUTES.users.verifyResend(id));
  return res.data.data;
}

export async function unlinkTelegram(id: string): Promise<User> {
  const res = await api.delete<{ data: User }>(ROUTES.users.unlinkTelegram(id));
  return res.data.data;
}
