import { ROUTES } from "@inventory/shared";
import type { Settings, SettingsPatchInput } from "@inventory/shared";

import { api } from "@/lib/api";

export async function getSettings(): Promise<Settings> {
  const res = await api.get<{ data: Settings }>(ROUTES.settings.root);
  return res.data.data;
}

export async function updateSettings(input: SettingsPatchInput): Promise<Settings> {
  const res = await api.patch<{ data: Settings }>(ROUTES.settings.root, input);
  return res.data.data;
}
