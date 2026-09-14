# Sub-PRD 1 — Identity & Authentication

Source: `/docs/PRD.md` §3, §7.1–7.7, parts of §8/§9/§11. See [`00-overview.md`](./00-overview.md)
for cross-cutting invariants and build order.

## Scope

Everything needed for a person to get from "no account" to "an authenticated, verified
session" and back (recovery), by either credential path. Excludes what an authenticated
user is *allowed to do* once in — that's [`02-users-admin.md`](./02-users-admin.md).

## 1. The identity rule (PRD §3.1)

Every account has exactly one **verified email address**; an email belongs to exactly one
account. Telegram is a sign-in method attached to an account, never an account of its own.

- Registering with an existing email → `409 DUPLICATE_EMAIL`.
- An unrecognised Telegram account collects name + email, then creates or attaches.
- A Telegram account attaches to at most one user → `409 TELEGRAM_ALREADY_LINKED`.

## 2. Account model (PRD §3.2)

```
User:
  _id
  displayName          required, 2–80 chars
  email                required, unique, lowercase, validated
  emailVerified        boolean, default false
  emailVerifiedAt      Date | null
  passwordHash         optional, bcrypt cost 12
  telegramId            optional, unique sparse, number
  telegramUsername     optional
  role                 enum ADMIN | STAFF, default STAFF        — full semantics: 02
  status               enum PENDING | ACTIVE | REJECTED         — full semantics: 02
  mustChangePassword   boolean, default false
  statusReason         optional, ≤ 300 chars
  statusChangedAt      Date | null
  statusChangedBy      ref User | null
  lastLoginAt          Date | null
  createdAt, updatedAt
```

**Credential invariant:** every user holds at least one of `passwordHash` or `telegramId`,
enforced in a pre-save hook and in the unlink endpoints. Removing the last credential →
`409 LAST_CREDENTIAL`.

**Bootstrapping:** the first account created in an empty database is `ADMIN` + `ACTIVE` +
`emailVerified: true`, no verification email, no approval step — otherwise an empty system
can never be approved by anyone. (Assumption 1, PRD §10.)

`role` and `status` are owned in full detail by [`02-users-admin.md`](./02-users-admin.md);
this doc only needs them to gate token issuance and route access.

## 3. Email + password (PRD §3.3)

**Register** — `POST /api/auth/register { displayName, email, password }`
- Password policy: min 10 chars, ≥1 letter + ≥1 digit, checked against a common-password
  denylist. One shared zod schema enforces this client + server.
- bcrypt cost 12; plaintext never leaves the handler, never logged.
- Duplicate email → `409 DUPLICATE_EMAIL`.
- Creates PENDING + unverified, sends verification email (§6 below), issues tokens so the
  client lands on `/verify-email`.

**Login** — `POST /api/auth/login { email, password }`
- Generic `401 INVALID_CREDENTIALS` whether email unknown or password wrong.
- Lockout: 5 consecutive failures → 15 min lock, `423 ACCOUNT_LOCKED` + `retryAfter`. Success
  clears the counter.
- Per-IP limit: 10 attempts / 15 min.
- Unverified users log in successfully but are routed to `/verify-email`, blocked from
  business routes with `403 EMAIL_UNVERIFIED`.
- `mustChangePassword: true` forces `/change-password`, blocks business routes with
  `403 PASSWORD_CHANGE_REQUIRED`.

**Change password** — `POST /api/auth/password/change { currentPassword, newPassword }`,
authenticated. Requires current password unless `mustChangePassword` is set. Revokes every
refresh token except the current session's.

## 4. Telegram sign-in (PRD §3.4)

Telegram proves control of a Telegram account; it never establishes identity alone — email does.

1. **Start** — `POST /api/auth/telegram/session` creates an `AuthSession`: random 32-byte
   nonce (stored only as SHA-256 hash), `purpose: LOGIN`, `status: AWAITING_START`,
   `expiresAt: now + 5 min`. Returns `{ sessionId, deepLink, expiresAt }`,
   `deepLink = https://t.me/<BOT_USERNAME>?start=<nonce>`.
2. **Present** — login page shows link (mobile button) / QR (desktop), countdown, "start
   over". Client polls `GET /api/auth/telegram/session/:id` every 2s.
3. **Link** — bot receives `/start <nonce>`; server resolves by nonce hash (rejects missing/
   expired/used), captures `telegram.id/username/first_name/last_name`, generates 6-digit
   OTP (stored only as SHA-256 hash), `otpExpiresAt: now + 2 min`, `attempts: 0`,
   `status: AWAITING_OTP`, sends code via bot chat.
4. **Verify** — `POST /api/auth/telegram/verify { sessionId, code }`, constant-time hash/
   expiry/attempts check. 3 failures destroy the session.
   - **(a) Known Telegram ID** → account found, tokens issued, session `CONSUMED`.
   - **(b) Unknown Telegram ID** → session → `AWAITING_PROFILE`, returns
     `{ status: "AWAITING_PROFILE", prefill: { displayName } }`. No tokens yet.
5. **Complete profile** — `POST /api/auth/telegram/complete { sessionId, displayName, email }`:
   - **(i) Email not in system** → create user (PENDING, unverified, `telegramId` set), send
     verification email, issue tokens, `CONSUMED`. Client → `/verify-email`.
   - **(ii) Email belongs to an existing account with no `telegramId`** → **no tokens
     issued.** Server creates a `TELEGRAM_LINK` token, emails a confirmation link. Session →
     `AWAITING_EMAIL_CONFIRM`. `POST /api/auth/telegram/link/confirm { token }` attaches
     `telegramId`. This is the anti-takeover control (Assumption 2, PRD §10) — without it,
     anyone who knows a colleague's email could attach their own Telegram to that login.
   - **(iii) Email belongs to an account with a different `telegramId`** →
     `409 TELEGRAM_ALREADY_LINKED`; admin can unlink from Users page (§`02`).

**Resend** — `POST /api/auth/telegram/resend { sessionId }`, 60s cooldown while
`AWAITING_OTP`, max 3/session, each resets the 2-min window.

**Linking from profile** — authenticated ACTIVE user with no Telegram opens
`POST /api/auth/telegram/link/session` (`purpose: LINK_TELEGRAM`). Already authenticated on
a verified account, so completing the OTP links immediately — no confirmation email.

## 5. Tokens (PRD §3.5)

Password login and OTP verification **converge on one `issueSession(user, req)`** — never
implement a second signing/cookie-setting path.

- **Access token** — JWT, 15 min, payload `{ sub, role, status, emailVerified, mustChangePassword, jti }`
- **Refresh token** — JWT, 7 days, rotated on use, stored hashed in `RefreshToken` with
  `jti, family, userAgent, ip, revokedAt`

Delivered two ways in the same response:

```
Cookies (browser primary)
  access_token   HttpOnly; Secure(prod); SameSite=Lax;    Path=/;         Max-Age=900
  refresh_token  HttpOnly; Secure(prod); SameSite=Strict; Path=/api/auth; Max-Age=604800
  csrf_token     Secure(prod); SameSite=Lax; Path=/  — JS-readable, not HttpOnly

Headers (non-browser clients)
  X-Access-Token, X-Refresh-Token — in Access-Control-Expose-Headers
```

`Secure` when `NODE_ENV === "production"`. Every unsafe request carries `X-CSRF-Token`
matching the cookie → else `403 CSRF_FAILED`. Refresh rotates with family-based reuse
detection: replaying a rotated token revokes the family, returns 401.

The client **ignores** `X-Access-Token`/`X-Refresh-Token` response headers (Assumption 8,
PRD §10) — reading them into JS would defeat httpOnly. They exist only for non-browser
clients.

Multiple concurrent sessions per user allowed. `POST /api/auth/logout-all` revokes all;
`/profile` lists active sessions.

## 6. Email service (PRD §3.6)

One interface, two adapters selected by `MAIL_DRIVER`:

```ts
interface EmailService {
  sendEmailVerification(to, { displayName, url }): Promise<void>
  sendPasswordReset(to, { displayName, url }): Promise<void>
  sendTelegramLinkConfirmation(to, { displayName, url, telegramUsername }): Promise<void>
  sendAccountStatusChanged(to, { displayName, status, reason? }): Promise<void>
}
```

- **`console`** (dev default, pre-Brevo) — logs + writes rendered HTML to
  `server/.mail/<timestamp>-<type>.html`; returns the URL in the API response only when
  `NODE_ENV !== "production"` (Assumption 5, PRD §10).
- **`smtp`** — nodemailer via Brevo (`smtp-relay.brevo.com:587`, STARTTLS). Sender must be a
  verified sender/domain in Brevo or delivery fails.

Fire-and-forget send with bounded retry (3 attempts, exponential backoff); permanent failure
logged with user id, surfaced in admin Users view as "last email failed" — never a 500 to
the caller.

## 7. Email verification (PRD §3.7)

`VerificationToken` backs all three link types:

```
_id, user (ref User), purpose (EMAIL_VERIFY | PASSWORD_RESET | TELEGRAM_LINK)
tokenHash (unique, SHA-256 of 32-byte random), payload (TELEGRAM_LINK: { telegramId, telegramUsername })
expiresAt (TTL index — 24h verify · 60min reset · 30min link), usedAt, createdAt
```

- Single-use; issuing a new token of a purpose invalidates outstanding ones of that purpose
  for that user.
- `POST /api/auth/email/verify { token }` → `emailVerified: true`, notifies admins the user
  is now approvable.
- `POST /api/auth/email/verify/resend` — authenticated, 3/hour, generic response.
- Links: `APP_URL + /verify-email?token=…`, `/reset-password?token=…`, `/link-telegram?token=…`.

An unverified user can change their own email — `PATCH /auth/email { email }` — since it's
not yet an identity anchor; this re-sends verification. Once verified, only an admin changes
it (Assumption 3, PRD §10).

## 8. Password reset (PRD §3.8)

Email link only — Telegram plays no part in recovery.

1. `POST /api/auth/password/reset/request { email }` — **always** `204`, existent or not.
   If it exists and is verified, emails a `PASSWORD_RESET` token; if it exists but is
   unverified, sends the verification email instead.
2. `/reset-password?token=…` — client calls `GET /api/auth/password/reset/check?token=…`
   first to show a friendly expired/invalid state.
3. `POST /api/auth/password/reset/complete { token, newPassword }` sets hash, marks token
   used, clears `mustChangePassword`, revokes every refresh token for the account.
4. Rate limits: 5/IP/hour, 3/email/hour.

**Admin fallbacks** (for when mail is down or an address is dead — owned operationally by
[`02-users-admin.md`](./02-users-admin.md), specified here since they're auth mechanics):

- `POST /api/users/:id/password/temp` — random temp password, returned once, sets
  `mustChangePassword: true`.
- `POST /api/users/:id/email/verify-manually` — admin-only, requires typed confirmation,
  records audit text; the documented pre-Brevo escape hatch.

## 9. Bot transport (PRD §3.9)

Dev: long polling. Prod: webhook at `POST /api/telegram/webhook`, registered on boot from
`PUBLIC_URL`, verified against `X-Telegram-Bot-Api-Secret-Token` (mismatch → 401, logged).
Selected by `TELEGRAM_MODE=polling|webhook`. One set of handlers, transport-agnostic.

Bot handles `/start <nonce>`, bare `/start` (explains sign-in), `/cancel`. Notifies linked
users on admin approve/reject/reinstate. Never exposes inventory data; never a recovery
channel.

## 10. Abuse controls (PRD §3.10)

- `/auth/telegram/session`, `/auth/telegram/verify` — 10/IP/15min each, + 3-attempt session limit
- `/auth/telegram/complete` — 5/session
- `/auth/login` — 10/IP/15min, + 5-failure account lockout
- `/auth/register` — 5/IP/hour
- `/auth/password/reset/request` — 5/IP/hour, 3/email/hour
- `/auth/email/verify/resend` — 3/user/hour
- One live `LOGIN` session per Telegram ID; a new one invalidates the previous
- Nonces, OTPs, link tokens: stored hashed, compared constant-time
- `AuthSession`, `VerificationToken`: TTL indexes

## 11. Pages (PRD §7.1–7.7)

- **`/login`** — Email tab (email, password, "Forgot password?", register link) + Telegram
  tab (deep link + QR + countdown, then 6-digit input with attempts + 60s resend). Last-used
  tab remembered.
- **`/register`** — display name, email, password, confirm, live policy feedback, "or sign
  up with Telegram". Success → `/verify-email`.
- **Telegram profile completion** — step inside Telegram tab on `AWAITING_PROFILE`: name
  (prefilled) + email, explains email is the account identity. On
  `AWAITING_EMAIL_CONFIRM`: "check your inbox" panel.
- **`/verify-email`** — no token: "we sent a link to {email}", resend on cooldown, "change my
  email" (unverified only, re-sends), sign-out. With token: verify, then `/pending` or
  dashboard.
- **`/pending`** — waiting explanation, polls `GET /api/auth/me` every 15s, navigates on
  approval.
- **`/rejected`** — shows `statusReason`, sign-out only, no polling.
- **`/forgot-password` · `/reset-password` · `/change-password`** — generic-confirmation
  request form; reset form validates token before asking for password, reports expiry with
  "request a new link"; change-password serves both voluntary and forced
  `mustChangePassword` flows.
- **`/profile`** — display name, email + verified badge, credential panel (add password,
  link/unlink Telegram, blocked by last-credential rule), active sessions with "sign out
  everywhere".

## 12. API surface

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
```

`POST /users/:id/password/temp`, `POST /users/:id/email/verify-manually`,
`POST /users/:id/email/verify/resend`, `DELETE /users/:id/credentials/telegram` are admin
actions specified in [`02-users-admin.md`](./02-users-admin.md); they operate on the models
defined here.

## 13. Data model reference

`AuthSession`, `VerificationToken`, `RefreshToken`, `LoginAttempt` — full shape in PRD §5
under those names. `AuthSession`:

```
nonceHash (unique, SHA-256) · purpose (LOGIN | LINK_TELEGRAM)
status (AWAITING_START | AWAITING_OTP | AWAITING_PROFILE | AWAITING_EMAIL_CONFIRM | CONSUMED)
telegramId · telegramUsername · user (ref | null) · otpHash · otpExpiresAt
attempts · resends · lastSentAt · expiresAt (TTL) · createdAt
```

## 14. Acceptance criteria (PRD §11, Identity + Verification/recovery + Status subsets)

- [ ] The first account through either path is ADMIN + ACTIVE + verified with no email
      sent; the second is STAFF + PENDING + unverified.
- [ ] Registering with an existing email returns `409 DUPLICATE_EMAIL` and creates nothing.
- [ ] Telegram sign-in with an unknown Telegram ID stops at the profile step, issues no
      tokens before completion.
- [ ] Completing it with a brand-new email creates one account with `telegramId` set and
      sends a verification email.
- [ ] Completing it with an email that already has a password-only account issues **no
      tokens**, sends a link, only attaches `telegramId` once the link is used.
- [ ] Completing it with an email whose account already has a different `telegramId`
      returns `409 TELEGRAM_ALREADY_LINKED`.
- [ ] After linking, signing in with Telegram reaches the same account as the password —
      one `_id`, one movement history.
- [ ] Unlinking the only credential returns `409 LAST_CREDENTIAL`.
- [ ] An unverified user is blocked from `GET /api/products` with `403 EMAIL_UNVERIFIED`,
      routed to `/verify-email`.
- [ ] A verification link works once; reuse → `TOKEN_INVALID`; after 24h → `TOKEN_EXPIRED`.
- [ ] `POST /auth/password/reset/request` returns 204 for real and fake email, no timing/
      body difference.
- [ ] A reset link expires after 60 minutes, single-use, revokes every refresh token for
      that account on completion.
- [ ] With `MAIL_DRIVER=console`, every flow is completable end to end without a mail
      provider.
- [ ] With `MAIL_DRIVER=smtp` and Brevo credentials, verification and reset mail is
      delivered from the configured sender.
- [ ] Five wrong passwords lock the account for 15 minutes with `423`; a correct password
      before the fifth clears the counter.

(Approval-gate and rejection/reinstatement criteria live in
[`02-users-admin.md`](./02-users-admin.md) since they're admin actions, though they exercise
the token/session machinery defined here.)

## Open question for the human (do not resolve silently)

PRD Assumption 6 (§10): registration's `DUPLICATE_EMAIL` response permits account
enumeration, while the reset endpoint deliberately avoids it. The PRD calls this
"acceptable for an internal tool" but flags it as reversible. Confirm before implementing
whether registration should also go generic, since it changes the `409` in Acceptance
Criterion 2 above.
