# Sub-PRD 6 — Platform Contract & Non-functional Requirements

Source: `/docs/PRD.md` §8 (envelope/error codes), §9, §10 (assumptions not already
distributed), and the seed script spec. See [`00-overview.md`](./00-overview.md) for
cross-cutting invariants. This sub-PRD defines what belongs in `/shared` — build it first,
since every other sub-PRD imports from it.

## Scope

Nothing here is a feature. This is the substrate: the response envelope, the full error
code enum, non-functional requirements (performance, a11y, security), the env schema, and
the seed data shape. It exists so both tracks build against one frozen contract instead of
each inventing their own error shape.

## 1. Response envelope (PRD §8)

```jsonc
{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 143, "totalPages": 8 } }
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "...", "details": { "onHand": 3 } } }
```

Per `server/CLAUDE.md`: built by helpers in `src/lib/response.ts`, never inline in
controllers. The central error middleware is the only place that formats an error response;
no raw Mongoose error ever reaches the client.

## 2. Error codes (PRD §8) — the full enum, one source of truth in `/shared`

| Code | HTTP | Raised by (owning sub-PRD) |
|---|---|---|
| `VALIDATION_ERROR` | 400 | any — zod schema failure |
| `UNAUTHORIZED` | 401 | `01` |
| `INVALID_CREDENTIALS` | 401 | `01` |
| `OTP_EXPIRED` | 401 | `01` |
| `OTP_INVALID` | 401 | `01` |
| `SESSION_EXPIRED` | 401 | `01` |
| `TOKEN_INVALID` | 401 | `01` |
| `TOKEN_EXPIRED` | 401 | `01` |
| `FORBIDDEN` | 403 | `02` |
| `ACCOUNT_PENDING` | 403 | `02` |
| `ACCOUNT_REJECTED` | 403 | `02` |
| `EMAIL_UNVERIFIED` | 403 | `01` |
| `PASSWORD_CHANGE_REQUIRED` | 403 | `01` |
| `CSRF_FAILED` | 403 | `01` |
| `NOT_FOUND` | 404 | any |
| `DUPLICATE_EMAIL` | 409 | `01` |
| `DUPLICATE_SKU` | 409 | `04` |
| `DUPLICATE_CATEGORY_TITLE` | 409 | `03` |
| `DUPLICATE_SUPPLIER_NAME` | 409 | `03` |
| `CATEGORY_IN_USE` | 409 | `03` |
| `SUPPLIER_IN_USE` | 409 | `03` |
| `INSUFFICIENT_STOCK` | 409 | `04` |
| `PRODUCT_ARCHIVED` | 409 | `04` |
| `TELEGRAM_ALREADY_LINKED` | 409 | `01` |
| `LAST_CREDENTIAL` | 409 | `01` |
| `ACCOUNT_LOCKED` | 423 | `01` |
| `RATE_LIMITED` | 429 | any rate-limited route |

Every error thrown server-side is an `AppError` carrying one of these codes — never a raw
string, never a code invented ad hoc in a controller (`server/CLAUDE.md`).

## 3. Non-functional requirements (PRD §9)

- **Performance**: product list under 300ms at 10k products. Dashboard math as aggregation
  pipelines, never Node-side reduction. Filtering/sorting/pagination all server-side,
  index-backed.
- **Client data layer**: TanStack Query; keys include every filter; mutations invalidate
  precisely; stepper and adjust modal optimistic with rollback. 401 → one silent refresh →
  retry → redirect. A 403 with `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `EMAIL_UNVERIFIED`, or
  `PASSWORD_CHANGE_REQUIRED` routes to the matching screen rather than toasting an error.
- **UI states**: loading (skeletons, not spinners) · empty (with a primary action) · error
  (with retry) · populated — required on every list. AlertDialog for destructive actions.
  sonner for feedback.
- **Accessibility**: keyboard-navigable tables and dialogs, focus trapped and restored,
  `aria-sort` on sortable headers, OTP input handling paste and arrows, correct
  `autocomplete` on email/password fields, status conveyed by text as well as color.
- **Security**: helmet, CORS restricted to the client origin with credentials, rate limits
  per `01-identity-auth.md` §10, bcrypt cost 12, no plaintext password/OTP/nonce/token ever
  logged, webhook secret verification, JWT secrets ≥ 32 bytes.

## 4. Environment schema

```
MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, APP_URL, CLIENT_ORIGIN, NODE_ENV,
TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_MODE, TELEGRAM_WEBHOOK_SECRET,
PUBLIC_URL, MAIL_DRIVER, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM,
MAIL_FROM_NAME
```

Shipped as `.env.example`, zod-validated at boot — the server refuses to start on a missing
or malformed value, and requires the SMTP block only when `MAIL_DRIVER=smtp`.

## 5. Seed script (PRD §9)

6 categories, 8 suppliers, ~60 products (several unassigned), ~400 movements across 90 days
attributed across seeded users, plus:

- one ADMIN / ACTIVE / verified with both credentials
- one STAFF / ACTIVE / verified with password only
- one STAFF / ACTIVE / verified with Telegram linked
- one STAFF / PENDING verified
- one STAFF / PENDING unverified
- one STAFF / REJECTED

— so every gate (approval, verification, lockout paths) is visible without a mail provider.
Owned by the server track (`server/CLAUDE.md`: `npm run seed`), but the shape above is
contract, not implementation detail, since the client's Storybook/manual-QA flows assume
this data exists.

## 6. What goes in `/shared`

Concretely, this sub-PRD is the spec for:

```
/shared
  schemas/     zod schemas per domain (auth, users, categories, suppliers, products, movements, settings)
  types.ts     z.infer from the schemas above — never hand-declared
  errors.ts    the error code enum in §2
  routes.ts    route path constants
```

Both tracks import from here; neither edits it to make their own code compile. Per root
`CLAUDE.md`: a perceived gap or wrong shape gets an entry in `CONTRACT-CHANGES.md`, not a
silent edit.

## Notes for implementers

- This file has no UI or acceptance criteria of its own — its "acceptance" is that every
  other sub-PRD's routes, error codes, and schemas trace back to something defined here
  with no drift.
- Build this first, or at minimum stub the error enum and envelope helpers before either
  track starts on `01`–`05`, since both depend on it existing.
