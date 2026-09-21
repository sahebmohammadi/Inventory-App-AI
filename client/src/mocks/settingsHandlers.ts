import { http, HttpResponse } from "msw";
import type { HttpHandler } from "msw";
import { can, settingsSchemas } from "@inventory/shared";
import type { Settings } from "@inventory/shared";

import { errorBody, mockCurrentUser } from "./handlers";

/** `/settings`, shaped by the /shared contract: everyone reads, only `settings:edit` saves. */

const DEFAULT_SETTINGS: Settings = {
  lowStockThreshold: 10,
  currency: "USD",
  updatedBy: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

let settings: Settings = DEFAULT_SETTINGS;
let failNextRead = false;

export function resetMockSettings(): void {
  settings = DEFAULT_SETTINGS;
  failNextRead = false;
}

/** Test seam: replaces some settings. */
export function seedMockSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
}

/** Test seam: the next GET /settings answers 500, for the page's error state. */
export function failNextMockSettingsRead(): void {
  failNextRead = true;
}

/** Test seam: the settings the mock currently holds. */
export function mockSettings(): Settings {
  return settings;
}

/** The threshold the mock `/products` stock-status filter classifies by. */
export function mockLowStockThreshold(): number {
  return settings.lowStockThreshold;
}

const failure = (code: Parameters<typeof errorBody>[0], message: string, status: number) =>
  HttpResponse.json(errorBody(code, message), { status });

export const settingsMockHandlers: HttpHandler[] = [
  http.get("*/api/settings", () => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "inventory:view")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    if (failNextRead) {
      failNextRead = false;
      return new HttpResponse(null, { status: 500 });
    }
    return HttpResponse.json({ data: settings });
  }),

  http.patch("*/api/settings", async ({ request }) => {
    const user = mockCurrentUser();
    if (!user) return failure("UNAUTHORIZED", "Authentication required", 401);
    if (!can(user.role, "settings:edit")) return failure("FORBIDDEN", "You don't have permission to do that", 403);
    const parsed = settingsSchemas.settingsPatchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return HttpResponse.json(
        errorBody("VALIDATION_ERROR", "Validation failed", parsed.error.flatten() as Record<string, unknown>),
        { status: 400 },
      );
    }
    settings = {
      ...settings,
      ...parsed.data,
      updatedBy: { _id: user._id, displayName: user.displayName },
      updatedAt: new Date().toISOString(),
    };
    return HttpResponse.json({ data: settings });
  }),
];
