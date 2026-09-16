import { env } from "../../config/env.js";

type DevMailSettings = Pick<typeof env, "MAIL_DRIVER" | "NODE_ENV">;

/**
 * PRD Assumption 5: an emailed link is echoed back in the API response only with the console
 * driver outside production, so a developer can finish a flow with no mail provider.
 */
export function devMailUrlFor(url: string, settings: DevMailSettings = env): string | undefined {
  return settings.MAIL_DRIVER === "console" && settings.NODE_ENV !== "production" ? url : undefined;
}
