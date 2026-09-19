import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { isGateErrorCode, ROUTES } from "@inventory/shared";
import type { GateErrorCode } from "@inventory/shared";

import { navigateTo } from "./navigation";

/**
 * Cookies + CSRF + the 401 -> refresh -> retry -> redirect chain live here (client/CLAUDE.md).
 * Feature code never deals with tokens directly, and never reads the X-Access-Token /
 * X-Refresh-Token response headers — those exist only for non-browser clients.
 */
declare module "axios" {
  interface AxiosRequestConfig {
    /**
     * Set on requests carrying an emailed link token: their TOKEN_INVALID / TOKEN_EXPIRED
     * describe the link, not the session, so they must reach the page instead of triggering
     * refresh-and-redirect.
     */
    skipAuthRefresh?: boolean;
    /**
     * Set on the "who am I?" call: it still refreshes an expired access token, but a failed
     * refresh means "Guest" — an answer for the route guards, not a reason to reload `/login`.
     */
    authProbe?: boolean;
  }
}

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_APP_URL}/api`,
  withCredentials: true,
});

function getCookie(name: string): string | undefined {
  const value = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];
  return value ? decodeURIComponent(value) : undefined;
}

const UNSAFE_METHODS = new Set(["post", "put", "patch", "delete"]);

api.interceptors.request.use((config) => {
  if (config.method && UNSAFE_METHODS.has(config.method.toLowerCase())) {
    const csrfToken = getCookie("csrf_token");
    if (csrfToken) {
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

// Only these 401s mean "your access token is missing or stale". Other 401s (wrong password,
// wrong/expired OTP, dead Auth session) are answers for the form that sent the request —
// refreshing would fail for a signed-out user and hard-redirect away mid sign-in.
const REFRESHABLE_401_CODES = new Set(["UNAUTHORIZED", "TOKEN_EXPIRED", "TOKEN_INVALID"]);

/** The contract error code a failed request came back with, if it carried one. */
export function errorCodeOf(error: unknown): unknown {
  if (!axios.isAxiosError(error)) return undefined;
  const body: unknown = error.response?.data;
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const errorBody: unknown = body.error;
  return typeof errorBody === "object" && errorBody !== null && "code" in errorBody
    ? errorBody.code
    : undefined;
}

/** The screen that explains each gated Account state, so a gated call never surfaces as an error. */
const GATE_SCREENS: Record<GateErrorCode, string> = {
  EMAIL_UNVERIFIED: "/verify-email",
  PASSWORD_CHANGE_REQUIRED: "/change-password",
  ACCOUNT_REJECTED: "/rejected",
  ACCOUNT_PENDING: "/pending",
};

// De-dupes concurrent refresh attempts so a burst of 401s only triggers one refresh call.
let refreshPromise: Promise<unknown> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const isRefreshCall = config?.url?.includes(ROUTES.auth.refresh);

    const code = errorCodeOf(error);
    if (error.response?.status === 403 && typeof code === "string" && isGateErrorCode(code)) {
      navigateTo(GATE_SCREENS[code]);
      throw error;
    }

    if (
      error.response?.status !== 401 ||
      !REFRESHABLE_401_CODES.has(code as string) ||
      !config ||
      config.skipAuthRefresh ||
      config._retried ||
      isRefreshCall
    ) {
      throw error;
    }

    config._retried = true;

    try {
      refreshPromise ??= api.post(ROUTES.auth.refresh).finally(() => {
        refreshPromise = null;
      });
      await refreshPromise;
      return api(config);
    } catch {
      if (!config.authProbe) window.location.assign("/login");
      throw error;
    }
  },
);
