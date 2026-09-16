import { http, HttpResponse } from "msw";
import type { GateErrorCode } from "@inventory/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { server } from "@/mocks/server";

import { api } from "./api";
import { setNavigator } from "./navigation";

const GATE_SCREENS: [GateErrorCode, string][] = [
  ["EMAIL_UNVERIFIED", "/verify-email"],
  ["PASSWORD_CHANGE_REQUIRED", "/change-password"],
  ["ACCOUNT_REJECTED", "/rejected"],
  ["ACCOUNT_PENDING", "/pending"],
];

afterEach(() => {
  setNavigator((path) => window.location.assign(path));
});

describe("api gate redirects", () => {
  it.each(GATE_SCREENS)("a 403 %s from any call navigates to %s", async (code, screen) => {
    const navigate = vi.fn();
    setNavigator(navigate);
    server.use(
      http.get("*/api/anything", () =>
        HttpResponse.json({ error: { code, message: "Gated" } }, { status: 403 }),
      ),
    );

    await expect(api.get("/anything")).rejects.toThrow();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(screen);
  });

  it("does not navigate for a 403 that isn't a gate code", async () => {
    const navigate = vi.fn();
    setNavigator(navigate);
    server.use(
      http.get("*/api/anything", () =>
        HttpResponse.json({ error: { code: "FORBIDDEN", message: "No" } }, { status: 403 }),
      ),
    );

    await expect(api.get("/anything")).rejects.toThrow();

    expect(navigate).not.toHaveBeenCalled();
  });
});
