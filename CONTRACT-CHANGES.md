# Contract Changes

Problems found in `/shared` while building against it, proposed fixes, and what's being done
in the meantime. `/shared` itself is not edited to resolve these — see root `CLAUDE.md`.

---

## 2026-09-14 — No generic 500 error code

**Problem**: `shared/errors.ts`'s `ERROR_CODES` enum covers 400/401/403/404/409/423/429, but
has no entry for an unexpected server error (500). The server's central error middleware
(`server/src/middleware/errorHandler.ts`) needs to respond with a well-formed
`ErrorEnvelope` for anything that isn't already a known `AppError` (an uncaught exception, a
raw Mongoose error, etc.) — that's the one case the current enum can't express.

**Proposed change**: add `INTERNAL_ERROR: 500` to `ERROR_CODES` in `shared/errors.ts`.

**In the meantime**: `errorHandler.ts`'s fallback branch tags the envelope
`"INTERNAL_ERROR"` (cast past the `ErrorCode` type, since that string isn't a real member
yet) and sets the HTTP status to `500` explicitly rather than via `httpStatusForError()`.
Functionally correct for now; the cast should be removed once the enum gains the entry.

---

## 2026-09-15 — No response schemas for the Telegram sign-in endpoints (Task 1b)

**Problem**: `shared/schemas/auth.ts` has request schemas and `ROUTES` entries for every
Telegram endpoint, but nothing describing what they return. Two of those responses are
two-outcome unions that the client must branch on (signed in vs. keep going), and there is no
enum for `AuthSession.status`. Building 1b without them would mean declaring the same shapes
separately in `/server` and `/client`, which is exactly the drift the frozen contract prevents.

**Proposed change**: append to `shared/schemas/auth.ts` (after `userEntitySchema`, which the
unions reference):

```ts
export const authSessionStatusSchema = z.enum([
  "AWAITING_START",
  "AWAITING_OTP",
  "AWAITING_PROFILE",
  "AWAITING_EMAIL_CONFIRM",
  "CONSUMED",
]);

export const telegramPrefillSchema = z.object({
  displayName: z.string(),
});

/** POST /auth/telegram/session */
export const telegramSessionStartResponseSchema = z.object({
  sessionId: z.string(),
  deepLink: z.string().url(),
  expiresAt: z.string().datetime(),
});

/**
 * GET /auth/telegram/session/:id. `resendsLeft` and `resendAvailableAt` are additive to the
 * PRD's `{ status, expiresAt, attemptsLeft, prefill? }`: they let the client render the 60s
 * resend countdown from server truth instead of a local timer that drifts across reloads.
 */
export const telegramSessionStatusResponseSchema = z.object({
  status: authSessionStatusSchema,
  expiresAt: z.string().datetime(),
  attemptsLeft: z.number().int().min(0),
  resendsLeft: z.number().int().min(0),
  resendAvailableAt: z.string().datetime().nullable(),
  prefill: telegramPrefillSchema.optional(),
});

/** POST /auth/telegram/verify — case (a) signs in; case (b) continues to the profile step. */
export const telegramVerifyResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("CONSUMED"), user: userEntitySchema }),
  z.object({ status: z.literal("AWAITING_PROFILE"), prefill: telegramPrefillSchema }),
]);

/**
 * POST /auth/telegram/complete — case (i) signs in; case (ii) waits on the emailed link.
 * `devMailUrl` is present only when MAIL_DRIVER=console outside production (PRD Assumption 5).
 * Case (iii) is the 409 TELEGRAM_ALREADY_LINKED error envelope, not a union member.
 */
export const telegramCompleteResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("CONSUMED"), user: userEntitySchema }),
  z.object({
    status: z.literal("AWAITING_EMAIL_CONFIRM"),
    devMailUrl: z.string().url().optional(),
  }),
]);

/** POST /auth/telegram/link/confirm — attaches Telegram only; issues no tokens. */
export const telegramLinkConfirmResponseSchema = z.object({
  linked: z.literal(true),
});
```

and to `shared/types.ts` (with the other `auth` types):

```ts
export type AuthSessionStatus = z.infer<typeof auth.authSessionStatusSchema>;
export type TelegramPrefill = z.infer<typeof auth.telegramPrefillSchema>;
export type TelegramSessionStartResponse = z.infer<typeof auth.telegramSessionStartResponseSchema>;
export type TelegramSessionStatusResponse = z.infer<typeof auth.telegramSessionStatusResponseSchema>;
export type TelegramVerifyResponse = z.infer<typeof auth.telegramVerifyResponseSchema>;
export type TelegramCompleteResponse = z.infer<typeof auth.telegramCompleteResponseSchema>;
export type TelegramLinkConfirmResponse = z.infer<typeof auth.telegramLinkConfirmResponseSchema>;
```

No existing schema, route, or error code changes.

**In the meantime**: Task 1b implementation is paused. No interim local copies of these
shapes are being written in `/server` or `/client`.

**Applied**: 2026-09-15 (issue #2) — added to `shared/schemas/auth.ts` and `shared/types.ts`
exactly as proposed.
