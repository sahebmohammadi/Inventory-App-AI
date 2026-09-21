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

---

## 2026-09-16 — No response schemas for the Email verification and Password reset endpoints (Task 1c)

**Problem**: `shared/schemas/auth.ts` has request schemas and `ROUTES` entries for register,
email verify, verification resend, change email and all three Password reset endpoints, but
nothing describing what they return. Task 1c needs:

- a register response that can carry the console driver's dev link (today the client types the
  body inline as a bare `User`, at `client/src/features/auth/api.ts`);
- bodies for verify, resend, change email and reset check that both sides agree on;
- `devMailUrl` wherever a response already has a body and an email was just sent (PRD
  Assumption 5, same rule as 1b's `telegramCompleteResponseSchema`).

Building 1c without these would mean declaring the same shapes separately in `/server` and
`/client`.

Separately, the `ROUTES` doc comment in `shared/routes.ts` says the client's axios baseURL is
`${APP_URL}/api`. Task 1c redefines the server's `APP_URL` as **the client app's public URL**
(PRD §3.7 builds emailed links from it), so that comment becomes wrong.

**Proposed change**: append to `shared/schemas/auth.ts` (after
`telegramLinkConfirmResponseSchema`):

```ts
/**
 * `devMailUrl` is present only when MAIL_DRIVER=console outside production (PRD Assumption 5),
 * and only on responses that already carry a body. Reset request never carries it.
 */
const devMailUrlSchema = z.string().url().optional();

/** POST /auth/register — the first Account in an empty system is sent no email. */
export const registerResponseSchema = z.object({
  user: userEntitySchema,
  devMailUrl: devMailUrlSchema,
});

/**
 * POST /auth/email/verify/resend. An already-verified Account gets `{}`, so the answer stays
 * generic.
 */
export const emailVerifyResendResponseSchema = z.object({
  devMailUrl: devMailUrlSchema,
});

/** PATCH /auth/email — unverified Accounts only; verified is 403 FORBIDDEN, taken is 409 DUPLICATE_EMAIL. */
export const patchEmailResponseSchema = z.object({
  user: userEntitySchema,
  devMailUrl: devMailUrlSchema,
});

/** POST /auth/email/verify — public; never returns the user. */
export const emailVerifyResponseSchema = z.object({
  verified: z.literal(true),
});

/**
 * GET /auth/password/reset/check — does not consume the token. Invalid or expired tokens are
 * the TOKEN_INVALID / TOKEN_EXPIRED error envelopes, not a union member.
 * POST /auth/password/reset/request and /complete are empty 204s and have no schema.
 */
export const passwordResetCheckResponseSchema = z.object({
  valid: z.literal(true),
});
```

and to `shared/types.ts` (with the other `auth` types):

```ts
export type RegisterResponse = z.infer<typeof auth.registerResponseSchema>;
export type EmailVerifyResendResponse = z.infer<typeof auth.emailVerifyResendResponseSchema>;
export type PatchEmailResponse = z.infer<typeof auth.patchEmailResponseSchema>;
export type EmailVerifyResponse = z.infer<typeof auth.emailVerifyResponseSchema>;
export type PasswordResetCheckResponse = z.infer<typeof auth.passwordResetCheckResponseSchema>;
```

and reword the doc comment at the top of `shared/routes.ts`:

```ts
/**
 * Route path constants, mounted under `/api` by the server (the client's axios baseURL is the
 * API server's origin + `/api`; that origin is not the server's `APP_URL`, which is the client
 * app's public URL). One source of truth so neither side hardcodes a path string that can
 * drift from the other. Paths with `:param` are functions; static paths are strings.
 */
```

No existing request schema, route constant or error code changes. Every addition is new, so
applying it breaks no current import: server and client should both still typecheck with no
code changes. The register call site and its cache update move to `RegisterResponse` in the
ticket that makes register send verification, not in this change.

**In the meantime**: Task 1c work that depends on these shapes (register sends verification,
verify link, resend/change email, Password reset) waits until this is applied. No interim local
copies of these shapes are being written in `/server` or `/client`. Tickets that don't touch
them (rate limiter, email delivery pipeline) can go ahead.

**Applied**: 2026-09-16 (issue #9) — added to `shared/schemas/auth.ts` and `shared/types.ts`,
and the `shared/routes.ts` doc comment reworded, exactly as proposed. Shared, server and
client all typecheck.

---

## 2026-09-19 — Admin user management gaps (Task 3)

**Revised 2026-09-20.** The original proposal called `GET /users` unpaginated and added a
`userListResponseSchema` wrapping the rows in `{ users }`. In the Task 3 grilling session the page
was specced as a paginated, sortable table (`client/CLAUDE.md`), which makes both of those wrong on
arrival. This revision proposes pagination and sort instead, and drops the wrapper so `/users`
returns `data: User[]` + `meta` exactly like `/categories` and `/suppliers`. A fifth gap — the
optional rejection reason — surfaced in the same session and is folded in here rather than filed
separately. Nothing was ever built against the original proposal.

**Problem**: `shared/schemas/users.ts` and `shared/errors.ts` can't fully express the `/users`
surface from sub-PRD 02 §4:

1. **`verified` filter is inverted for `"false"`.** `userQuerySchema.verified` is
   `z.coerce.boolean().optional()`. Query strings are strings, and `Boolean("false") === true`, so
   `GET /users?verified=false` returns *verified* Accounts.
2. **No pagination or sort.** `userQuerySchema` has no `page`, `limit`, `sort` or `order`, so the
   endpoint can only ever return every matching Account in one fixed order. Every other list
   endpoint in the contract takes `paginationQuerySchema` plus a `sort`/`order` pair.
3. **No response schema for the temporary password.** `POST /users/:id/password/temp` returns a
   shape nothing in `/shared` describes, so the client would have to redeclare it.
4. **No dedicated error codes for self-protection.** "An admin can't reject or demote themselves"
   and "the last active admin can't be demoted or rejected" both come back as a generic
   `FORBIDDEN`. The `/users` UI can't tell either apart from a missing permission.
5. **The rejection reason is optional.** PRD §7.13 says "Reject with reason", and `/rejected` shows
   `statusReason` to the person who was shut out — but `userPatchSchema.statusReason` is
   `.optional()`, so a rejection can leave them with no explanation and no next step. Marking the
   field required in the client form instead would be the hand-rolled parallel validation that root
   `CLAUDE.md` rule 5 forbids.

**Proposed change** — in `shared/schemas/users.ts`:

```ts
import { z } from "zod";
import { accountStatusSchema, roleSchema } from "./auth";
import { paginationQuerySchema, sortOrderSchema } from "./common";

/** GET /users — newest first unless asked otherwise; `limit` keeps the shared default of 20. */
export const userQuerySchema = paginationQuerySchema.extend({
  status: accountStatusSchema.optional(),
  role: roleSchema.optional(),
  verified: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["createdAt", "displayName", "lastLoginAt"]).default("createdAt"),
  order: sortOrderSchema.default("desc"),
});

/**
 * PATCH /users/:id. A rejection must say why: the reason is the only thing `/rejected` can show
 * the person it shut out. Every other transition ignores it.
 */
export const userPatchSchema = z
  .object({
    role: roleSchema.optional(),
    status: accountStatusSchema.optional(),
    statusReason: z.string().max(300).optional(),
  })
  .superRefine((patch, ctx) => {
    if (patch.status === "REJECTED" && !patch.statusReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["statusReason"],
        message: "A rejection needs a reason",
      });
    }
  });

/** POST /users/:id/password/temp — the only time the plaintext is ever returned. */
export const tempPasswordResponseSchema = z.object({
  temporaryPassword: z.string(),
});
```

In `shared/types.ts` (with the other `users` types):

```ts
export type TempPasswordResponse = z.infer<typeof users.tempPasswordResponseSchema>;
```

In `shared/errors.ts`:

```ts
  SELF_ACTION: 403,   // an admin rejecting or demoting their own Account
  LAST_ADMIN: 409,    // the change would leave no active admin
```

`LAST_ADMIN` is a 409 because it's a conflict with current state, not a permission — it clears as
soon as another active admin exists. Neither code joins `GATE_ERROR_CODES`.

**No `userListResponseSchema`.** `GET /users` returns the rows as the envelope's own `data`, with a
`PageMeta` alongside: `{ data: User[], meta }`. That is the shape `findPage` + `sendData` already
produce for `/categories` and `/suppliers`, and the client's existing `listPage` helper reads it
unchanged. A second list convention that exists only on this one endpoint would be the drift the
frozen contract is for.

Everything else these routes return already has a schema: PATCH, verify-manually and unlink Telegram
return `userEntitySchema`, and admin resend returns `emailVerifyResendResponseSchema`.
Verify-manually takes no body, because its typed confirmation is UI-only.

**Knock-on**: `userPatchSchema` becomes a `ZodEffects`, so it loses the `ZodObject` builder methods
— `.extend()`, `.partial()`, `.pick()`, `.omit()`. Nothing in `/server` or `/client` calls any of
them on it today, and `validate()` uses `.parse`, which is unaffected. If a future task needs a
derived shape, derive it from the inner object and re-apply the refinement.

**In the meantime**:
- The server still returns `{ users }` from `GET /users` and `{ temporaryPassword }` from the temp
  password route. The temp-password type stays declared locally in
  `server/src/services/users/userAdminCredentials.service.ts`, marked as pending this entry.
- Self-action and last-admin refusals throw `FORBIDDEN`
  (`server/src/services/users/userStatus.service.ts`).
- `?verified=false` stays wrong. Its test in `server/tests/users.routes.test.ts` is `it.skip`'d.
- Rejections with an empty reason are accepted.
- The client `/users` page waits for this to be applied.

**Applied**: 2026-09-20, at the user's request in the Task 3 session — `shared/schemas/users.ts`,
`shared/types.ts` and `shared/errors.ts`, as proposed. `/shared` and `/client` typecheck. `/server`
is left with the two expected errors in `users.controller.ts` and `users.routes.ts`, which Stage 1
of Task 3 resolves.

One consequence this entry did not predict, found on applying it: `validate()`
(`server/src/middleware/validate.ts`) is typed `validate<T>(schema: ZodType<T>)`, which pins a
schema's **input** type to its **output** type. `userQuerySchema`'s `verified` transform makes the
two differ, so the middleware rejects it — the `.default()`s are fine, the transform is not. The
fix is in `/server`, not the contract: widen to
`validate<TOut, TIn = TOut>(schema: ZodType<TOut, ZodTypeDef, TIn>, ...)`, which was verified to
accept `categoryQuerySchema`, `userQuerySchema` and the refined `userPatchSchema`.

---

## 2026-09-19 — Role → permission map (RBAC)

**Problem**: The contract defines `Role` but not what each Role may do. The permissions matrix (PRD §4 / sub-PRD 02 §2) existed only as prose. So the server hardcoded `requireRole("ADMIN")` per route, and the client would have to repeat the same decisions to show or hide actions. Those are two copies that can drift, and adding a Role would mean editing every route.

**Change**: new file `shared/permissions.ts`, re-exported from `shared/index.ts`:

- `PERMISSIONS`: one Permission per matrix row, in PRD order: `inventory:view`, `products:edit`, `movements:record`, `products:archive`, `catalog:edit`, `catalog:delete`, `users:manage`, `users:credentials`, `settings:edit`, `stock:reconcile`, `account:self`. The PRD's "Edit settings · run reconcile" row is split into two Permissions.
- `type Permission`
- `ROLE_PERMISSIONS`: ADMIN gets everything. STAFF gets `inventory:view`, `products:edit`, `movements:record`, `catalog:edit`, `account:self`.
- `can(role, permission)`

This is purely additive. No existing schema, type, route or error code changes. Shared, server and client all typecheck.

Rules that depend on the target record, not the caller's Role, are deliberately not Permissions. These are self-protection, last active admin, the approval gate and no negative stock. They stay in server services.

**Applied**: 2026-09-19, at the user's explicit request in the Task 3 session. The server now guards with `authorized(permission)` (`server/src/middleware/guards.ts`). `requireRole` / `adminOnly` are removed. `server/tests/permissions.test.ts` pins the map to the PRD matrix row by row.

---

## 2026-09-19 — Device sessions list and set-password conflict (Task 1d)

**Problem**: `/profile` must list the Account's active Device sessions (PRD §3.5, §7.7). But `/shared` has neither a route nor a response shape for that list, so the client would have to redeclare it. Separately, `POST /auth/password/set` is "no existing password" only (PRD §12). No error code says "this Account already has a password": `FORBIDDEN` would read as a permission problem.

**Proposed change** — in `shared/routes.ts`, under `auth`:

```ts
    sessions: "/auth/sessions",
```

In `shared/schemas/auth.ts`:

```ts
/**
 * One Device session = one refresh-token family (one sign-in; survives rotation).
 * `signedInAt` is the family's first token; `lastActiveAt`, `userAgent` and `ip` come from its
 * latest. `current` marks the family the caller's own access token belongs to.
 */
export const deviceSessionSchema = z.object({
  id: z.string(),
  signedInAt: z.string().datetime(),
  lastActiveAt: z.string().datetime(),
  userAgent: z.string().optional(),
  ip: z.string().optional(),
  current: z.boolean(),
});

/** GET /auth/sessions — revoked and expired families are omitted; newest activity first. */
export const deviceSessionListResponseSchema = z.object({
  sessions: z.array(deviceSessionSchema),
});
```

In `shared/types.ts`:

```ts
export type DeviceSession = z.infer<typeof auth.deviceSessionSchema>;
export type DeviceSessionListResponse = z.infer<typeof auth.deviceSessionListResponseSchema>;
```

In `shared/errors.ts`:

```ts
  PASSWORD_ALREADY_SET: 409,   // POST /auth/password/set on an Account that has a password
```

The other Task 1d routes need no new shapes:
- `POST /auth/password/set`, `DELETE /auth/credentials/:method` and `PATCH /auth/profile` return `userEntitySchema`, the same as the admin unlink.
- `POST /auth/telegram/link/session` returns `telegramSessionStartResponseSchema`.
- A link-purpose `POST /auth/telegram/verify` returns the existing `CONSUMED` member of `telegramVerifyResponseSchema`.
- `POST /auth/logout-all` is an empty 204.

This change is purely additive.

**In the meantime**: nothing is built against it; Task 1d waits for approval.

**Applied**: 2026-09-19, approved by the user in the Task 1d session.

---

## 2026-09-19 — Catalog list query, clearable fields, product counts (Task 2)

**Problem**: three gaps in `shared/schemas/categories.ts` and `shared/schemas/suppliers.ts`:

1. The update schemas were `.partial()` of fields that are all `.optional()`, so a PATCH could
   never clear an optional field: absent means "unchanged", `""` fails the `email`/`telegram`
   rules, and `null` was rejected. Once a supplier had an email, nothing could remove it.
2. No query schema for `GET /categories` / `GET /suppliers`, though PRD §7.10 asks for search.
3. Nothing lets the card grids show how many products use each record.

**Change** (agreed in the Task 2 grilling session; applied with plan approval):

- `categoryUpdateSchema` / `supplierUpdateSchema` are written out explicitly. `title`/`name` stay
  non-nullable; every optional field is `.nullable().optional()` — `null` clears it and the
  record stores it as absent, so the entity schemas are unchanged. Create schemas unchanged.
- `categoryQuerySchema` / `supplierQuerySchema` = `paginationQuerySchema.extend({ limit
  default 12, search (trim, ≤ 100), sort: "title" | "createdAt" (suppliers: "name" |
  "createdAt") default "createdAt", order default "desc" })`. Responses carry `PageMeta`.
- `categoryListItemSchema` / `supplierListItemSchema` = entity + `productCount` (int ≥ 0).
  List responses only; the count includes archived products, matching the in-use delete guard.
- `shared/types.ts`: `CategoryQuery`, `CategoryListItem`, `SupplierQuery`, `SupplierListItem`.

**Applied**: 2026-09-19, approved by the user in the Task 2 session.

---

## 2026-09-21 — Reconcile response and query, populated `createdBy` (Task 4a)

**Problem**: three gaps in `/shared` for the stock ledger.

1. No schema or type for the `GET /admin/reconcile` response, and none for its `?fix=true`
   query, so the route can't go through `validate()` (root CLAUDE.md rule 5).
2. `movementEntitySchema.createdBy` is a plain string, but PRD §5 says it is populated
   (`displayName`, `email`, `role`) in the history modal, the ledger and the recent-movements
   feed. Nothing in 4a returns a movement over HTTP, but 4c and 4d will.
3. `GET /admin/reconcile?fix=true` changes data behind a GET; anything that prefetches or
   crawls the URL can trigger a repair. The route is fixed in `ROUTES.admin.reconcile` and the PRD.

**Proposed change**:

- Add `reconcileQuerySchema` (`fix`: boolean, default false, parsing `"true"`/`"false"`) and
  `reconcileReportSchema` = `{ checked: int, mismatches: [{ productId, sku, quantity,
  ledgerSum }], fixed?: int }`, plus `ReconcileQuery` and `ReconcileReport` in `shared/types.ts`.
- Make `movementEntitySchema.createdBy` an object `{ _id, displayName, email, role }`.
- Decide whether the repair should move to `POST /admin/reconcile`.

**In the meantime**: `ReconcileReport` is declared in `server/src/services/stock.service.ts`, and
the controller reads `req.query.fix === "true"` directly. The route stays `GET` as specified.
No movement is returned over HTTP yet, so nothing is built against `createdBy`.

---

## 2026-09-21 — Product list rows, query and update strictness (Task 4b)

**Problem**: four gaps in `shared/schemas/products.ts`.

1. `productEntitySchema.category` / `.supplier` are bare ids, but the table shows both by name.
2. `productQuerySchema.sort` was a free string and `order` had no default.
3. `archived` was `z.coerce.boolean()`, and `Boolean("false")` is `true`, so `?archived=false` would have returned archived products.
4. `productUpdateSchema` stripped unknown keys, so a `quantity` in PATCH succeeded silently; the PRD says both "ignored" and "rejected".

**Change** (agreed in the Task 4b grilling session):

- `productListItemSchema` = entity with `category: {_id, title}` and `supplier: {_id, name} | null`; `ProductListItem` type. Returned by list, detail, create, update, archive and restore.
- `productSortSchema` = `title | salePrice | quantity | createdAt`; `sort` defaults `createdAt`, `order` defaults `desc`. `ProductSort` type.
- `archived` is `"true" | "false"`, default `"false"`: active only, or archived only, never both.
- `productUpdateSchema` is `.strict()` (a `quantity` key is a 400) and `imageUrl` is `.nullable()` so an image can be cleared.
- `bulkSupplierAssignSchema.productIds` is capped at 100.

**Applied**: 2026-09-21, authorised by the user in the Task 4b session.

---

## 2026-09-21 — Populated `createdBy` and movement responses (Task 4c)

**Problem**: 4c is the first task to return movements over HTTP (`GET /products/:id/movements`,
`POST /movements`, `GET /movements`), and `/shared` has no schema for what those return.

1. `movementEntitySchema.createdBy` is a bare id, but PRD §5 says it is populated
   (`displayName`, `email`, `role`) in the history modal, the ledger and the feed. This is the
   open item 2 of the Task 4a entry above.
2. No response schema for a page of movements, and no `MovementEntity` type.

**Proposed change**:

- `movementEntitySchema.createdBy` becomes `{ _id, displayName, email, role }`.
- Add `movementListResponseSchema` = `{ items: MovementEntity[] } + PageMeta`, and export
  `MovementEntity` and `MovementListResponse` from `shared/types.ts`.
- `productMovementsQuerySchema` stays as is (merging it into `movementQuerySchema` is 4d's business).

**In the meantime**: no code is written against the new shape. Server and client work for
Task 4c is paused until this is applied.

**Applied**: 2026-09-21, authorised by the user in the Task 4c session. `movementListResponseSchema`
is the array of entities (the envelope's `meta` carries `PageMeta`, as every other list does).

---

## 2026-09-21 — Ledger totals, row value, authors list, archivedBy name (Task 4d)

**Problem**: `/movements` and `/archived` need data the contract can't carry yet.

1. PRD §7.11 / sub-PRD 04 §4 say `GET /movements` returns totals for the active filter (summary
   strip). `movementListResponseSchema` is a bare array and `meta` is only `PageMeta`.
2. The ledger's "value" column has no field. Money is computed on the server, never the client.
3. The `user` filter needs a list of people, but the only user listing is `users:manage`-gated and
   staff hold `inventory:view` on `/movements`.
4. `/archived` shows who archived a product, but `productEntitySchema.archivedBy` is a bare id.

**Proposed change** (agreed in the Task 4d grilling session):

- `movementTotalsSchema` = `{ unitsIn, unitsOut, inboundValue, income }`. `unitsIn` = Σ positive
  `delta` (RECEIVE and positive ADJUSTMENT); `unitsOut` = Σ |negative `delta`|; `inboundValue` =
  RECEIVE only (`delta × unitCost`); `income` = SHIP only (`|delta| × unitPrice`). Computed over the
  whole filter, returned in the envelope `meta` beside `PageMeta`. Export `MovementTotals`;
  extend `PageMeta`/envelope typing accordingly.
- `movementEntitySchema.value: number` — RECEIVE `delta × unitCost`, SHIP `|delta| × unitPrice`,
  ADJUSTMENT signed `delta × unitCost`, from the price snapshots, rounded by the shared formatter.
- `ROUTES.movements.authors = "/movements/authors"` (`inventory:view`), returning
  `movementAuthorSchema[]` = `{ _id, displayName }` of Accounts that wrote at least one Movement.
  Export `MovementAuthor`.
- `productEntitySchema.archivedBy` becomes `{ _id, displayName } | null` in
  `productListItemSchema`, for every product endpoint.

**In the meantime**: no code is written against the new shapes. Server, client and the archive
seed for Task 4d are paused until this is applied.

**Applied**: 2026-09-21, authorised by the user in the Task 4d session. `LedgerMeta` (`PageMeta & { totals }`)
is exported from `shared/types.ts`; `productListItemSchema` omits and redeclares `archivedBy`.

**Addendum (Task 4d, applied 2026-09-21, authorised by the user)**: the ledger's "product + SKU"
column had no data — `movementEntitySchema.product` is a bare id. Added
`movementEntitySchema.productRef = { _id, title, sku }` and kept `product` as the id, so existing
readers are untouched. The server populates it on every movement it returns.

---

## 2026-09-21 — Settings: non-empty patch, supported currency, `updatedBy` (Task 5a)

**Problem**: three gaps in `shared/schemas/settings.ts`, from the Task 5a grilling session.

1. `settingsPatchSchema` accepts `{}` (both keys optional). Rejecting it in the server by hand
   would be a second validation path (root CLAUDE.md rule 5).
2. `currency` accepts any three letters, so `"ABC"` gets saved and every amount renders as
   "ABC 1.00".
3. Nothing records who changed the settings, even though a threshold change alters low-stock
   reporting across the app. The rest of the app records authorship (`createdBy`, `archivedBy`).

**Proposed change**:

- `settingsPatchSchema.currency`: after `.toUpperCase()`, refine it against
  `Intl.supportedValuesOf("currency")` (ISO 4217 codes the runtime can format).
- `settingsPatchSchema`: `.refine` requiring at least one of `lowStockThreshold` / `currency`.
- `settingsEntitySchema.updatedBy`: `z.object({ _id, displayName }).nullable()`. It's `null`
  while the document still holds the defaults it was created with on first read (nobody has
  edited it); the seed sets a seeded admin. `Settings` picks this up via `z.infer`.

**In the meantime**: no Settings code is written against these shapes. Task 5a is paused until
this is applied.

**Applied**: 2026-09-21, approved by the user in the Task 5a session. `supportedCurrencies` is
also exported from the same file so the client's currency picker and the refinement use one list.
Follow-up from code review (same session): `supportedCurrencies` falls back to `[]` on a runtime
without `Intl.supportedValuesOf`, where the refinement accepts any `[A-Z]{3}` code. The shape of
the contract is unchanged.

---

## 2026-09-21 — Dashboard query and response schemas (Task 5b)

**Problem**: `ROUTES.dashboard` names `/dashboard/summary`, `/dashboard/series` and
`/dashboard/alerts`, but `/shared` has no schema for what they take or return. Without them the
server and the client would each declare the shapes.

**Proposed change**: a new `shared/schemas/dashboard.ts`, exported as `dashboardSchemas`, with
types in `types.ts`. These decisions come from the Task 5b grilling session:

- `dashboardRangeQuerySchema` (summary): `from`, `to` are required coerced dates, with
  `to ≥ from` and a span of at most `DASHBOARD_MAX_RANGE_DAYS` (366) days, plus one hour of
  slack, so a custom range of 366 local days across a DST change still passes.
- `dashboardSeriesQuerySchema`: the same range, plus `interval` (optional `"day" | "week"`, and
  the server derives it when absent: ≤ 31 days → day) and `tz` (an IANA zone, default `"UTC"`).
  Buckets are the viewer's calendar days or ISO weeks starting on Monday.
- `dashboardSummarySchema`: `current` (activeProducts, stockValue, lowStockCount,
  outOfStockCount; always as of now, archived products excluded) and `range` (inboundValue,
  income, cogs, grossProfit; RECEIVE / SHIP only, as PRD §5 defines them).
- `dashboardSeriesSchema`: `{ interval, buckets: [{ date: "YYYY-MM-DD", unitsIn, unitsOut,
  valueIn, valueOut }] }`, with every bucket in the range present (zero-filled). Units count
  every positive or negative delta, adjustments included, as the ledger strip does. Value is
  both sides at the movement's `unitCost` snapshot, so the in and out bars compare like with like.
- `dashboardAlertsQuerySchema`: `limit`, 1–50, default 10. `dashboardAlertListSchema`: active
  products with `quantity ≤ lowStockThreshold`, out of stock first, then ascending quantity.
  Each row carries `{ _id, title, sku, unit, quantity }`.

**In the meantime**: nothing is built against these shapes until they're applied.

**Applied**: 2026-09-21. The user approved the Task 5b plan with these recommendations.

---

## 2026-09-21 — Dashboard "All time" range (Task 5b follow-up)

**Problem**: the user asked for an "All time" preset on the dashboard. That's beyond PRD §7.8's
Today · 7d · 30d · This month · Custom. The dashboard queries require `from` and cap the span at
366 days, and a range of several years in weekly buckets would mean hundreds of bars.

**Proposed change** (`shared/schemas/dashboard.ts`), chosen by the user:

- `from` becomes optional on `dashboardRangeQuerySchema` and `dashboardSeriesQuerySchema`.
  Leaving it out means "since the first movement". The order check and the 366-day cap apply
  only when `from` is given.
- `dashboardIntervalSchema` gains `"month"`. When no interval is given, the server derives it
  from the effective span (for all time, from the first movement): ≤ 31 days → day,
  ≤ 366 days → week, beyond → month. Existing presets and custom ranges keep the buckets they
  had. A month bucket's `date` is the first of the month.
- With no `from` and an empty ledger, the series has the single bucket holding `to`.

**In the meantime**: nothing is built against this until it's applied.

**Applied**: 2026-09-21. The user picked these options in the Task 5b session.
