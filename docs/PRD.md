# Product Inventory Manager — PRD v1.3

**Status:** Ready for implementation
**Changes from v1.2:** Email is now the account identity — every account has one, verified, and one person has exactly one account · Telegram sign-up collects name + email · password reset moves to an emailed link (Brevo SMTP via nodemailer) · Telegram-based reset removed

**Stack**

- Client: React + Vite + TypeScript, Tailwind, shadcn/ui, TanStack Query, TanStack Table, react-hook-form + zod
- Server: Node.js + Express + TypeScript, MongoDB (Mongoose), zod, bcrypt, grammY, nodemailer (Brevo SMTP)

---

## 1. Summary

A single-tenant inventory management web app for a small business. Staff record goods coming in and going out; the system keeps an append-only stock movement ledger — each entry attributed to the person who made it — and derives on-hand quantity, stock value, and income from that ledger.

**Two core principles.**

1. The stock movement ledger is the source of truth. No code path changes a product's quantity without writing a movement, and no movement is written without a real user attached.
2. Email is the account identity. One person, one account — reachable by password or by Telegram, but never two records.

## 2. Goals & non-goals

**Goals**

- Always-accurate on-hand quantity, fully traceable to who changed it, when, and why.
- Two convenient sign-in methods that resolve to a single account.
- A reliable recovery path that doesn't depend on an admin being awake.
- Visibility into what's running low, what the inventory is worth, and who supplies it.

**Non-goals for v1**

- Multi-warehouse stock, purchase/sales orders, invoices, customers
- Barcode scanning, CSV import/export, multi-currency
- SSO / OAuth providers beyond Telegram

## 3. Identity and authentication

### 3.1 The identity rule

Every account has exactly one **verified email address**, and an email address belongs to exactly one account. Telegram is a _sign-in method attached to an account_, never an account in its own right. Consequently:

- Registering with an existing email → `409 DUPLICATE_EMAIL`.
- Signing in with an unrecognised Telegram account collects a name and email, and either creates the account or attaches Telegram to the existing one (§3.4).
- A Telegram account can be attached to at most one user → `409 TELEGRAM_ALREADY_LINKED`.

### 3.2 Account model

```
User:
  _id
  displayName          required, 2–80 chars
  email                required, unique, lowercase, validated
  emailVerified        boolean, default false
  emailVerifiedAt      Date | null
  passwordHash         optional, bcrypt cost 12
  telegramId           optional, unique sparse, number
  telegramUsername     optional
  role                 enum ADMIN | STAFF, default STAFF
  status               enum PENDING | ACTIVE | REJECTED, default PENDING
  mustChangePassword   boolean, default false
  statusReason         optional, ≤ 300 chars
  statusChangedAt      Date | null
  statusChangedBy      ref User | null
  lastLoginAt          Date | null
  createdAt, updatedAt
```

**Credential invariant:** every user holds at least one of `passwordHash` or `telegramId`. Enforced in a pre-save hook and in the unlink endpoints; removing the last credential → `409 LAST_CREDENTIAL`.

**Statuses**

| Status     | Tokens issued | App access                                                                               | Set by                  |
| ---------- | ------------- | ---------------------------------------------------------------------------------------- | ----------------------- |
| `PENDING`  | Yes           | No — every business route returns `403 ACCOUNT_PENDING`; client shows the waiting screen | System, on registration |
| `ACTIVE`   | Yes           | Yes, per role                                                                            | Admin approval          |
| `REJECTED` | Yes           | No — `403 ACCOUNT_REJECTED`; client shows the rejected screen with `statusReason`        | Admin                   |

`REJECTED` covers both refusing an applicant and revoking an active user, and is reversible — reinstating restores the prior role. Rejection revokes all refresh tokens immediately, so live sessions die within one access-token lifetime at worst.

**Approval gate:** an admin **cannot** approve a user whose `emailVerified` is false. The Users table shows an "unverified" badge, the approve action is disabled with a tooltip, and the admin gets "resend verification" instead. See §3.8 for the manual override.

**Bootstrapping:** the first account created in an empty database is `ADMIN` + `ACTIVE` + `emailVerified: true`, with no verification email and no approval step. Otherwise an empty system can never be approved by anyone.

### 3.3 Email + password

**Register** — `POST /api/auth/register { displayName, email, password }`

- Password policy: minimum 10 characters, at least one letter and one digit, checked against a short common-password denylist. One shared zod schema enforces this on both sides.
- bcrypt cost 12. The plaintext never leaves the handler and is never logged.
- Duplicate email → `409 DUPLICATE_EMAIL`.
- Creates the user as PENDING + unverified, sends the verification email (§3.6), and issues tokens so the client lands directly on `/verify-email`.

**Login** — `POST /api/auth/login { email, password }`

- A single generic `401 INVALID_CREDENTIALS` whether the email is unknown or the password wrong.
- Account lockout: 5 consecutive failures → 15-minute lock (`423 ACCOUNT_LOCKED` with `retryAfter`). A success clears the counter.
- Per-IP limit: 10 attempts / 15 min.
- Unverified users log in successfully but are routed to `/verify-email` and blocked from business routes with `403 EMAIL_UNVERIFIED`.
- `mustChangePassword: true` forces `/change-password` and blocks business routes with `403 PASSWORD_CHANGE_REQUIRED`.

**Change password** — `POST /api/auth/password/change { currentPassword, newPassword }`, authenticated. Requires the current password unless `mustChangePassword` is set. Revokes every refresh token except the current session's.

### 3.4 Telegram sign-in

Telegram proves control of a Telegram account. It never establishes identity on its own — identity is the email.

1. **Start.** `POST /api/auth/telegram/session` creates an `AuthSession` with a random 32-byte nonce (stored only as a SHA-256 hash), `purpose: LOGIN`, `status: AWAITING_START`, `expiresAt: now + 5 min`. Returns `{ sessionId, deepLink, expiresAt }` where `deepLink` is `https://t.me/<BOT_USERNAME>?start=<nonce>`.
2. **Present.** The login page shows the link as a button (mobile) and a QR (desktop), with a countdown and a "start over" action. The client polls `GET /api/auth/telegram/session/:id` every 2 s.
3. **Link.** The user presses Start; the bot receives `/start <nonce>`. The server resolves the session by nonce hash, rejecting anything missing, expired, or used; captures `telegram.id`, `username`, `first_name`, `last_name`; generates a 6-digit OTP; stores only its SHA-256 hash with `otpExpiresAt: now + 2 min`, `attempts: 0`; sets `status: AWAITING_OTP`; and sends the code in the bot chat.
4. **Verify.** `POST /api/auth/telegram/verify { sessionId, code }` checks hash, expiry, and attempts in constant time. Three failures destroy the session. On success the branch depends on the Telegram ID:

   **(a) Known Telegram ID** → the account is found. Tokens are issued and the session is `CONSUMED`. Done.

   **(b) Unknown Telegram ID** → session moves to `AWAITING_PROFILE` and returns `{ status: "AWAITING_PROFILE", prefill: { displayName } }` where `displayName` is seeded from the Telegram first/last name. No tokens yet. The client shows a short form: **name** and **email**.

5. **Complete profile** — `POST /api/auth/telegram/complete { sessionId, displayName, email }`, which resolves one of three ways:

   **(i) Email is not in the system** → create the user (PENDING, unverified, `telegramId` attached), send the verification email, issue tokens, `CONSUMED`. Client lands on `/verify-email`.

   **(ii) Email belongs to an existing account with no `telegramId`** → **no tokens are issued.** The server creates a `TELEGRAM_LINK` token and emails a confirmation link to that address. The session moves to `AWAITING_EMAIL_CONFIRM`, and the client shows "check your email to confirm". Clicking the link (`POST /api/auth/telegram/link/confirm { token }`) attaches `telegramId` to that account. The user then signs in with Telegram normally. Nothing about the existing account is revealed beyond the fact that a confirmation was sent.

   **(iii) Email belongs to an account that already has a different `telegramId`** → `409 TELEGRAM_ALREADY_LINKED`, with a message pointing at the account's existing sign-in methods. An admin can unlink from the Users page.

Case (ii) is the whole reason for the confirmation email: without it, anyone who knows a colleague's email address could attach their own Telegram account to that colleague's login.

**Resend.** `POST /api/auth/telegram/resend { sessionId }` — allowed after a 60 s cooldown while `AWAITING_OTP`, maximum 3 per session, each resetting the 2-minute window.

**Linking from profile.** An authenticated ACTIVE user with no Telegram opens `POST /api/auth/telegram/link/session` (`purpose: LINK_TELEGRAM`). Because they are already authenticated on a verified account, completing the OTP links immediately — no confirmation email needed.

### 3.5 Tokens

Password login and OTP verification converge on one `issueSession(user, req)`.

- **Access token** — JWT, 15 min, payload `{ sub, role, status, emailVerified, mustChangePassword, jti }`
- **Refresh token** — JWT, 7 days, rotated on use, stored hashed in a `RefreshToken` document with `jti`, `family`, `userAgent`, `ip`, `revokedAt`

Delivered two ways in the same response:

_Cookies (primary transport for the browser)_

```
access_token   HttpOnly; Secure (prod); SameSite=Lax;    Path=/;         Max-Age=900
refresh_token  HttpOnly; Secure (prod); SameSite=Strict; Path=/api/auth; Max-Age=604800
csrf_token     Secure (prod); SameSite=Lax; Path=/  — readable by JS, not HttpOnly
```

_Headers (non-browser clients)_ — `X-Access-Token`, `X-Refresh-Token`, both in `Access-Control-Expose-Headers`.

`Secure` applies when `NODE_ENV === "production"`. Every unsafe request carries `X-CSRF-Token` matching the cookie → otherwise `403 CSRF_FAILED`. Refresh rotates with family-based reuse detection: replaying a rotated token revokes the family and returns 401.

Multiple concurrent sessions per user are allowed (phone and desktop). `POST /api/auth/logout-all` revokes them all, and `/profile` lists active sessions.

### 3.6 Email service

All transactional email goes through one `EmailService` interface:

```ts
interface EmailService {
  sendEmailVerification(to, { displayName, url }): Promise<void>
  sendPasswordReset(to, { displayName, url }): Promise<void>
  sendTelegramLinkConfirmation(to, { displayName, url, telegramUsername }): Promise<void>
  sendAccountStatusChanged(to, { displayName, status, reason? }): Promise<void>
}
```

Two adapters, chosen by `MAIL_DRIVER`:

- **`console`** (default in development, and what you run before Brevo is set up) — logs the message and writes the rendered HTML to `server/.mail/<timestamp>-<type>.html`, and returns the URL in the API response **only when `NODE_ENV !== "production"`** so flows are testable without a mail provider.
- **`smtp`** — nodemailer against Brevo's relay: `smtp-relay.brevo.com`, port 587, STARTTLS, username = Brevo login, password = Brevo SMTP key. Sender must be a verified sender or authenticated domain in Brevo or delivery fails.

Templates are simple responsive HTML with a plaintext alternative, built from one layout. Sending is fire-and-forget with a bounded retry (3 attempts, exponential backoff); a permanent failure is logged with the user id and surfaced in the admin Users view as "last email failed", never as a 500 to the user.

### 3.7 Email verification

`VerificationToken` documents back all three link types.

```
_id
user        required, ref User
purpose     enum EMAIL_VERIFY | PASSWORD_RESET | TELEGRAM_LINK
tokenHash   required, unique, SHA-256 of a 32-byte random value
payload     optional — for TELEGRAM_LINK: { telegramId, telegramUsername }
expiresAt   Date (TTL index) — 24 h verify · 60 min reset · 30 min link
usedAt      Date | null
createdAt
```

- Single-use. Issuing a new token of a purpose invalidates outstanding ones of that purpose for that user.
- `POST /api/auth/email/verify { token }` sets `emailVerified: true`, and notifies admins that a user is now approvable.
- `POST /api/auth/email/verify/resend` — authenticated, 3 per hour, generic response.
- Links point at `APP_URL` + `/verify-email?token=…`, `/reset-password?token=…`, `/link-telegram?token=…`.

### 3.8 Password reset

Email link only. Telegram plays no part in recovery.

1. `POST /api/auth/password/reset/request { email }` — **always** returns `204`, whether or not the account exists, so the endpoint can't be used to test addresses. If the account exists and is verified, a `PASSWORD_RESET` token is emailed. If it exists but is unverified, the verification email is sent instead.
2. The link opens `/reset-password?token=…`. The client calls `GET /api/auth/password/reset/check?token=…` to show a friendly expired/invalid state before asking for a password.
3. `POST /api/auth/password/reset/complete { token, newPassword }` sets the hash, marks the token used, clears `mustChangePassword`, and revokes every refresh token for the account.
4. Rate limits: 5 requests per IP per hour, 3 per email per hour.

**Admin fallbacks**, for when mail is down or an address is dead:

- `POST /api/users/:id/password/temp` — random temporary password, returned once for out-of-band handover, sets `mustChangePassword: true`.
- `POST /api/users/:id/email/verify-manually` — marks an email verified without a link. Admin-only, requires a typed confirmation, records `statusReason`-style audit text, and is the documented escape hatch for the pre-Brevo period.

### 3.9 Bot transport

Development uses long polling; production uses a webhook at `POST /api/telegram/webhook`, registered on boot from `PUBLIC_URL` and verified against `X-Telegram-Bot-Api-Secret-Token` (mismatches dropped with 401 and logged). Selected by `TELEGRAM_MODE=polling|webhook`. Handler logic is transport-agnostic: one set of handlers, two feeds.

The bot handles `/start <nonce>`, bare `/start` (explains sign-in), and `/cancel`. It notifies linked users when an admin approves, rejects, or reinstates them. It never exposes inventory data and is never a recovery channel.

### 3.10 Abuse controls

- `/auth/telegram/session` and `/auth/telegram/verify` — 10 per IP / 15 min each, plus the 3-attempt session limit
- `/auth/telegram/complete` — 5 per session
- `/auth/login` — 10 per IP / 15 min, plus the 5-failure account lockout
- `/auth/register` — 5 per IP / hour
- `/auth/password/reset/request` — 5 per IP / hour, 3 per email / hour
- `/auth/email/verify/resend` — 3 per user / hour
- One live `LOGIN` session per Telegram ID; a new one invalidates the previous
- Nonces, OTPs, and link tokens stored hashed, compared in constant time
- `AuthSession` and `VerificationToken` carry TTL indexes

## 4. Users & permissions

| Capability                                                                  | Admin | Staff |
| --------------------------------------------------------------------------- | ----- | ----- |
| View dashboard, products, categories, suppliers, movements                  | ✅    | ✅    |
| Create / edit products · assign suppliers                                   | ✅    | ✅    |
| Record movements — Receive, Ship, Adjustment (reason required)              | ✅    | ✅    |
| Archive / restore products                                                  | ✅    | ❌    |
| Create / edit categories and suppliers                                      | ✅    | ✅    |
| Delete a category or supplier                                               | ✅    | ❌    |
| Approve / reject / reinstate users, change roles                            | ✅    | ❌    |
| Resend verification, verify manually, issue temp passwords, unlink Telegram | ✅    | ❌    |
| Edit settings · run reconcile                                               | ✅    | ❌    |
| Manage own profile and credentials                                          | ✅    | ✅    |

Enforced server-side by `requireAuth` → `requireVerified` → `requireActive` → `requireRole`. An admin cannot reject or demote themselves, and the last active admin cannot be demoted or rejected.

## 5. Data model

### Category

```
title (required, unique case-insensitive, 2–60) · description (optional, ≤ 500) · timestamps
```

Not archivable. Deletion blocked while any product references it, archived included → `409 CATEGORY_IN_USE`.

### Supplier

```
name (required, unique case-insensitive, 2–120) · contactPerson (≤ 120) · phone (≤ 32)
telegram (@handle, ≤ 64) · email (validated) · address (≤ 300) · notes (≤ 1000) · timestamps
```

Same deletion rule → `409 SUPPLIER_IN_USE`.

### Product

```
title       required, 2–120
sku         required, unique, uppercase, trimmed
category    required, ref Category
supplier    optional, ref Supplier | null
unit        enum PCS | KG | G | L | BOX | PACK, default PCS
costPrice   required, ≥ 0
salePrice   required, ≥ 0
quantity    integer ≥ 0, system-maintained projection (§6)
imageUrl    optional
archivedAt  Date | null       archivedBy ref User | null
createdBy   required, ref User
timestamps
```

`quantity` is never writable through the product API; an opening balance is a RECEIVE movement. Null supplier displays as **Unassigned**, reachable via `?supplier=unassigned`.

Indexes: `{ sku: 1 } unique` · `{ category: 1, archivedAt: 1 }` · `{ supplier: 1, archivedAt: 1 }` · `{ archivedAt: 1, quantity: 1 }` · text on `title` + `sku`.

### StockMovement (immutable — no update, no delete)

```
product        required, ref Product
type           enum RECEIVE | SHIP | ADJUSTMENT
delta          signed integer ≠ 0   (RECEIVE > 0 · SHIP < 0 · ADJUSTMENT either)
quantityAfter  integer ≥ 0 — running balance after this movement
reason         required for ADJUSTMENT (4–200); optional note otherwise
unitCost       snapshot of product.costPrice at write time
unitPrice      snapshot of product.salePrice at write time
createdBy      required, ref User — never optional, never defaulted, no system placeholder
createdAt
```

**Attribution is mandatory.** `recordMovement()` takes `userId` as a required argument; the schema marks `createdBy` required. Every entry point obeys this — adjust modal, inline stepper, opening balances, seed script. `createdBy` is populated (`displayName`, `email`, `role`) and shown in the history modal, the ledger, and the recent-movements feed, and drives `?user=`.

Indexes: `{ product: 1, createdAt: -1 }` · `{ createdAt: -1 }` · `{ type: 1, createdAt: -1 }` · `{ createdBy: 1, createdAt: -1 }`.

Derived money: RECEIVE → `inboundValue = delta × unitCost` · SHIP → `income = |delta| × unitPrice`, `cogs = |delta| × unitCost` · ADJUSTMENT → `valueDelta = delta × unitCost`.

### AuthSession

```
nonceHash (unique, SHA-256) · purpose (LOGIN | LINK_TELEGRAM)
status (AWAITING_START | AWAITING_OTP | AWAITING_PROFILE | AWAITING_EMAIL_CONFIRM | CONSUMED)
telegramId · telegramUsername · user (ref | null) · otpHash · otpExpiresAt
attempts · resends · lastSentAt · expiresAt (TTL) · createdAt
```

### VerificationToken · RefreshToken · LoginAttempt

Per §3.7, §3.5, and §3.3 respectively.

### Settings

```
lowStockThreshold (integer ≥ 0, default 10 — global) · currency (default "USD") · updatedAt
```

## 6. Stock integrity rules

1. **One write path.** `recordMovement({ productId, type, quantity, reason, note, userId })` in `server/src/services/stock.service.ts` is the only code that writes `product.quantity`, and `userId` is required.
2. **No negative stock, for anyone.** A SHIP or negative ADJUSTMENT taking on-hand below zero → `409 INSUFFICIENT_STOCK` with current on-hand, surfaced inline in the modal.
3. **Atomicity.**
   ```js
   Product.findOneAndUpdate(
     { _id, archivedAt: null, quantity: { $gte: shipQty } },
     { $inc: { quantity: delta } },
     { new: true },
   );
   ```
   `null` means the guard failed → reject. If the movement insert throws, compensate by reversing the `$inc`. On a replica set, use a transaction.
4. **`quantity` is a projection.** `GET /api/admin/reconcile` recomputes `Σ delta` per product and reports mismatches; `?fix=true` repairs.
5. **Archived products are frozen** → `409 PRODUCT_ARCHIVED`.
6. **Price snapshots** are copied at write time; editing prices never changes historical financials.

## 7. Pages

Shell: sidebar — Dashboard, Products, Categories, Suppliers, Stock Movements, Archived, and (admin) Users with a pending badge, Settings. Topbar with avatar, display name, `/profile`, sign-out. List filters mirror into the URL.

**7.1 `/login`** — Email tab (email, password, "Forgot password?", link to register) and Telegram tab (deep link + QR + countdown, then the 6-digit input with attempts and a 60 s resend countdown). Last-used tab remembered.

**7.2 `/register`** — display name, email, password, confirm, with live policy feedback, plus "or sign up with Telegram". On success → `/verify-email`.

**7.3 Telegram profile completion** — a step inside the Telegram tab once the session reports `AWAITING_PROFILE`: name (prefilled from Telegram) and email, with an explanation that the email is the account identity. On `AWAITING_EMAIL_CONFIRM`, a "check your inbox" panel explaining that an existing account was found and the link must be confirmed from that address.

**7.4 `/verify-email`** — two modes. Without a token: "we sent a link to {email}", with a resend button on a cooldown, a "change my email" action (allowed only while unverified, and it re-sends), and sign-out. With a token in the URL: verify, then continue to `/pending` or the dashboard.

**7.5 `/pending` and `/rejected`** — pending shows the waiting explanation and polls `GET /api/auth/me` every 15 s, navigating onward on approval. Rejected shows `statusReason` and sign-out only, with no polling.

**7.6 `/forgot-password` · `/reset-password` · `/change-password`** — request form with a deliberately generic confirmation; the reset form validates the token before asking for a password and reports expiry clearly with a "request a new link" action; change-password serves both voluntary changes and the forced `mustChangePassword` screen.

**7.7 `/profile`** — display name, email (with verified badge), credential panel (add password, link/unlink Telegram per §3.4, blocked by the last-credential rule), and active sessions with "sign out everywhere".

**7.8 `/` Dashboard** — date range (Today · 7d · 30d · This month · Custom, default 30d). Current-state KPIs: active products · total stock value `Σ (quantity × costPrice)` · low stock · out of stock. Range KPIs: inbound value · income · COGS · gross profit. Recharts chart of stock in vs out, bucketed by day (≤ 31 days) or week, with a units/value toggle. Alert table (out-of-stock first, then ascending quantity; 10 rows linking to `/products?stockStatus=low_stock`). Recent movements feed with the acting user.

**7.9 `/products`** — TanStack Table with `manualPagination`, `manualSorting`, `manualFiltering`. Header: search (title or SKU, debounced 300 ms) · category filter · supplier filter with **Unassigned** · stock status (`all` · `in_stock` · `low_stock` · `out_of_stock`, where out is `quantity === 0`, low is `0 < quantity ≤ lowStockThreshold`) · column visibility persisted to localStorage · "Add product". Columns: selection · thumbnail · title + SKU (sortable) · category · supplier · cost · sale (sortable) · quantity + unit + badge (sortable) · stepper · actions. Server-side single-column sort with `aria-sort`, default `createdAt` desc, pagination at 20 with 20/50/100 options.

Bulk "Assign supplier" over selected rows. Inline stepper: `+` = RECEIVE 1, `−` = SHIP 1, debounced 500 ms and coalesced into one movement, optimistic with rollback, `−` disabled at 0. Row actions: Edit · Adjust stock (Receive/Ship/Adjustment, live resulting on-hand, submit blocked below zero) · Stock history (10 per page, filterable by type, showing the user) · Archive (admin, records `archivedBy`).

Product form: title, SKU, category (searchable, inline create), supplier (searchable, clearable, inline create), unit, cost price, sale price, image URL with preview; on create only, an optional opening quantity writing a RECEIVE attributed to the creator.

**7.10 `/categories` and `/suppliers`** — matching card grids with search, add/edit dialogs, admin-only delete surfacing the in-use error with a link to the filtered product list. Supplier cards add contact details and "View products".

**7.11 `/movements`** — read-only ledger, newest first, 25 per page. Filters: product, type, user, date range. Columns: date+time, product + SKU, type badge, signed quantity, resulting balance, unit cost, unit price, value, reason/note, user. Summary strip with units in, units out, inbound value, income for the active filter.

**7.12 `/archived`** — archived products with search and category/supplier filters; Restore (admin) and read-only history.

**7.13 `/users` (admin)** — display name, email with verified badge, Telegram handle, role, status, joined, last login; pending first. Actions: Approve (disabled while unverified, with tooltip) · Reject with reason · Reinstate · Change role · Resend verification · Verify manually · Issue temporary password · Unlink Telegram. Self-targeting destructive actions disabled.

**7.14 `/settings` (admin)** — low-stock threshold and currency; threshold changes re-evaluate badges app-wide.

## 8. API

```
POST   /auth/register                     { displayName, email, password }
POST   /auth/login                        { email, password }
POST   /auth/telegram/session             → { sessionId, deepLink, expiresAt }
GET    /auth/telegram/session/:id         → { status, expiresAt, attemptsLeft, prefill? }
POST   /auth/telegram/verify              { sessionId, code }
POST   /auth/telegram/complete            { sessionId, displayName, email }
POST   /auth/telegram/resend              { sessionId }
POST   /auth/telegram/link/session        (authenticated)
POST   /auth/telegram/link/confirm        { token }
POST   /auth/email/verify                 { token }
POST   /auth/email/verify/resend          (authenticated)
PATCH  /auth/email                        { email }   (authenticated, unverified only)
POST   /auth/password/reset/request       { email }            → always 204
GET    /auth/password/reset/check         ?token=
POST   /auth/password/reset/complete      { token, newPassword }
POST   /auth/password/change              { currentPassword, newPassword }
POST   /auth/password/set                 { password }   (authenticated, no existing password)
POST   /auth/refresh   POST /auth/logout   POST /auth/logout-all
GET    /auth/me        PATCH /auth/profile { displayName }
DELETE /auth/credentials/:method          (password | telegram)

POST   /telegram/webhook                  (secret-token protected)

GET/POST /categories   PATCH/DELETE /categories/:id
GET/POST /suppliers    PATCH/DELETE /suppliers/:id

GET    /products    ?search=&category=&supplier=&stockStatus=&sort=&order=&page=&limit=&archived=
POST   /products    (optional openingQuantity)
GET    /products/:id    PATCH /products/:id   (quantity in body → rejected)
POST   /products/:id/archive    POST /products/:id/restore
PATCH  /products/bulk/supplier  { productIds, supplierId }
GET    /products/:id/movements  ?type=&page=&limit=

GET    /movements   ?product=&type=&user=&from=&to=&page=&limit=   → + totals
POST   /movements   { productId, type, quantity, reason?, note? }

GET    /dashboard/summary ?from=&to=   GET /dashboard/series ?from=&to=&interval=
GET    /dashboard/alerts  ?limit=
GET/PATCH /settings

GET    /users ?status=&role=&verified=&search=
PATCH  /users/:id { role?, status?, statusReason? }
POST   /users/:id/password/temp          POST /users/:id/email/verify-manually
POST   /users/:id/email/verify/resend    DELETE /users/:id/credentials/telegram

GET    /admin/reconcile ?fix=true
```

**Envelope**

```jsonc
{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 143, "totalPages": 8 } }
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "...", "details": { "onHand": 3 } } }
```

**Error codes** — `VALIDATION_ERROR` (400) · `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `OTP_EXPIRED`, `OTP_INVALID`, `SESSION_EXPIRED`, `TOKEN_INVALID`, `TOKEN_EXPIRED` (401) · `FORBIDDEN`, `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `EMAIL_UNVERIFIED`, `PASSWORD_CHANGE_REQUIRED`, `CSRF_FAILED` (403) · `NOT_FOUND` (404) · `DUPLICATE_EMAIL`, `DUPLICATE_SKU`, `DUPLICATE_CATEGORY_TITLE`, `DUPLICATE_SUPPLIER_NAME`, `CATEGORY_IN_USE`, `SUPPLIER_IN_USE`, `INSUFFICIENT_STOCK`, `PRODUCT_ARCHIVED`, `TELEGRAM_ALREADY_LINKED`, `LAST_CREDENTIAL` (409) · `ACCOUNT_LOCKED` (423) · `RATE_LIMITED` (429).

## 9. Non-functional requirements

- **Performance:** product list under 300 ms at 10k products. Dashboard math as aggregation pipelines, never Node-side reduction. Filtering, sorting, pagination all server-side and index-backed.
- **Client data layer:** TanStack Query; keys include every filter; mutations invalidate precisely; stepper and adjust modal optimistic. 401 → one silent refresh → retry → redirect. A 403 with `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `EMAIL_UNVERIFIED`, or `PASSWORD_CHANGE_REQUIRED` routes to the matching screen rather than toasting an error.
- **UI states:** loading (skeletons), empty (with a primary action), error (with retry), populated — on every list. AlertDialog for destructive actions. sonner for feedback.
- **Accessibility:** keyboard-navigable tables and dialogs, focus trapped and restored, `aria-sort` on sortable headers, OTP input handling paste and arrows, correct `autocomplete` on email and password fields, status conveyed by text as well as colour.
- **Security:** helmet, CORS restricted to the client origin with credentials, rate limits per §3.10, bcrypt cost 12, no plaintext password, OTP, nonce, or link token ever logged, webhook secret verification, JWT secrets ≥ 32 bytes.
- **Env:** `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_URL`, `CLIENT_ORIGIN`, `NODE_ENV`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_MODE`, `TELEGRAM_WEBHOOK_SECRET`, `PUBLIC_URL`, `MAIL_DRIVER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_FROM_NAME`. Shipped as `.env.example`, zod-validated at boot — the server refuses to start on a missing or malformed value, and requires the SMTP block only when `MAIL_DRIVER=smtp`.
- **Seed script:** 6 categories, 8 suppliers, ~60 products (several unassigned), ~400 movements across 90 days attributed across seeded users, plus one ADMIN/ACTIVE/verified with both credentials, one STAFF/ACTIVE/verified with password only, one STAFF/ACTIVE/verified with Telegram linked, one STAFF/PENDING verified, one STAFF/PENDING unverified, one STAFF/REJECTED — so every gate is visible without a mail provider.

## 10. Assumptions made while drafting

1. The first account in an empty database is admin + active + verified, with no email sent. Everyone after is staff + pending + unverified.
2. Case (ii) in §3.4 — Telegram sign-in with an email that already has an account — issues **no tokens** until the emailed link is clicked. The alternative (trusting the claim) is an account-takeover path.
3. An unverified user can change their own email (it's not yet an identity anchor), which re-sends verification. Once verified, only an admin changes it.
4. Multiple concurrent device sessions are allowed; "one account" means one record per person, not one session.
5. Before Brevo is configured, `MAIL_DRIVER=console` writes links to disk and returns them in the API response outside production; admins can also verify manually. Production must use `smtp`, and the server should warn loudly at boot if it doesn't.
6. Registration returns `DUPLICATE_EMAIL`, which permits enumeration; the reset endpoint deliberately does not. Acceptable for an internal tool — switch registration to a generic response if not.
7. Staff can record manual adjustments; the required reason plus mandatory attribution is the control, not the permission.
8. Tokens in response headers alongside httpOnly cookies mean a browser client _could_ read them, negating httpOnly. The React client ignores those headers; they exist for non-browser clients.
9. Images by URL, no upload. Global low-stock threshold. Single currency, no tax. Suppliers attach to products, not to individual movements.

## 11. Acceptance criteria

**Identity**

- [ ] The first account through either path is ADMIN + ACTIVE + verified with no email sent; the second is STAFF + PENDING + unverified.
- [ ] Registering with an existing email returns `409 DUPLICATE_EMAIL` and creates nothing.
- [ ] Telegram sign-in with an unknown Telegram ID stops at the profile step and issues no tokens before it is completed.
- [ ] Completing it with a brand-new email creates one account with `telegramId` set and sends a verification email.
- [ ] Completing it with an email that already has a password-only account issues **no tokens**, sends a link to that address, and only attaches `telegramId` once the link is used.
- [ ] Completing it with an email whose account already has a different `telegramId` returns `409 TELEGRAM_ALREADY_LINKED`.
- [ ] After linking, signing in with Telegram reaches the same account as signing in with the password — one `_id`, one movement history.
- [ ] Unlinking the only credential returns `409 LAST_CREDENTIAL`.

**Verification and recovery**

- [ ] An unverified user is blocked from `GET /api/products` with `403 EMAIL_UNVERIFIED` and routed to `/verify-email`.
- [ ] An admin cannot approve an unverified user; the endpoint refuses even when called directly.
- [ ] A verification link works once; reusing it returns `TOKEN_INVALID`; after 24 h, `TOKEN_EXPIRED`.
- [ ] `POST /auth/password/reset/request` returns 204 for both a real and a fake email, with no timing or body difference.
- [ ] A reset link expires after 60 minutes, is single-use, and on completion revokes every refresh token for that account.
- [ ] With `MAIL_DRIVER=console`, every flow is completable end to end without a mail provider.
- [ ] With `MAIL_DRIVER=smtp` and Brevo credentials, verification and reset mail is delivered from the configured sender.

**Status**

- [ ] Rejecting an active user revokes their refresh tokens; their next refresh fails and they land on `/rejected` with the reason.
- [ ] Reinstating restores the prior role and access. The last active admin cannot reject or demote themselves.
- [ ] Five wrong passwords lock the account for 15 minutes with `423`; a correct password before the fifth clears the counter.

**Inventory**

- [ ] No code path can write a movement with a null `createdBy`; ledger, history modal, and feed all show the acting user, and `?user=` filters correctly.
- [ ] Creating a product with an opening quantity of 25 produces exactly one RECEIVE of +25 attributed to the creator.
- [ ] `PATCH /products/:id` with `quantity` in the body does not change the quantity.
- [ ] Shipping 10 from a product with 4 on hand returns 409 with `onHand: 4`; quantity unchanged.
- [ ] Five fast `+` clicks produce one RECEIVE of +5.
- [ ] A staff user can adjust stock; a staff user calling archive directly receives 403.
- [ ] Editing a sale price does not alter income totals for prior shipments.
- [ ] Deleting an in-use category or supplier returns 409 and the record survives.
- [ ] `?supplier=unassigned` is exact; bulk-assign clears rows from that filter.
- [ ] Archiving hides the product, keeps its history, records `archivedBy`, and rejects new movements with 409.
- [ ] `GET /admin/reconcile` reports zero mismatches after the seed and after 200 scripted random movements.
- [ ] Category + supplier + low-stock + search combined, then sorted by quantity, returns a correct paginated set that survives a refresh.
