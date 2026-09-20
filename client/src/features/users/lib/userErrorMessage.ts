import { errorCodeOf } from "@/lib/api";

/**
 * Friendly copy per contract code, following `LoginForm`'s convention: the server's own
 * `message` is never shown — it's written for developers and can leak detail about an Account.
 */
const MESSAGES: Record<string, string> = {
  SELF_ACTION: "You can't do that to your own account.",
  LAST_ADMIN: "This is the last active admin. Promote someone else first.",
  LAST_CREDENTIAL: "That's this account's only way to sign in.",
  FORBIDDEN: "That isn't allowed for this account.",
  NOT_FOUND: "That account no longer exists.",
  RATE_LIMITED: "Too many attempts. Please try again later.",
};

export function userErrorMessage(error: unknown): string {
  const code = errorCodeOf(error);
  return (typeof code === "string" && MESSAGES[code]) || "Something went wrong. Please try again.";
}
