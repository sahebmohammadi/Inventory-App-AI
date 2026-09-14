# Sub-PRD 2 — Users & Access Control

Source: `/docs/PRD.md` §3.2 (role/status fields), §4, §7.13, parts of §8/§11. See
[`00-overview.md`](./00-overview.md) for cross-cutting invariants. Depends on
[`01-identity-auth.md`](./01-identity-auth.md) for the `User` model, token issuance, and
credential rules — this doc only covers *who can do what* and the admin surface for
managing accounts.

## Scope

The role/status state machine and its enforcement, the permissions matrix, and the admin
`/users` page and its actions. Registration, login, and the Telegram flow themselves are
out of scope here (see `01`).

## 1. Role and status (PRD §3.2)

```
role    enum ADMIN | STAFF, default STAFF
status  enum PENDING | ACTIVE | REJECTED, default PENDING
```

| Status     | Tokens issued | App access                                                                         | Set by                  |
| ---------- | ------------- | ----------------------------------------------------------------------------------- | ------------------------ |
| `PENDING`  | Yes           | No — every business route returns `403 ACCOUNT_PENDING`; client shows waiting screen | System, on registration |
| `ACTIVE`   | Yes           | Yes, per role                                                                        | Admin approval           |
| `REJECTED` | Yes           | No — `403 ACCOUNT_REJECTED`; client shows rejected screen with `statusReason`        | Admin                    |

`REJECTED` covers both refusing an applicant and revoking an active user, and is
reversible — reinstating restores the prior role. Rejection revokes all refresh tokens
immediately, so live sessions die within one access-token lifetime at worst.

**Approval gate:** an admin **cannot** approve a user whose `emailVerified` is false. The
Users table shows an "unverified" badge, Approve is disabled with a tooltip, and the admin
gets "resend verification" instead (manual override: `01-identity-auth.md` §8).

## 2. Permissions matrix (PRD §4)

| Capability                                                                  | Admin | Staff |
| ---------------------------------------------------------------------------- | ----- | ----- |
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

Enforced server-side by the full guard chain:
`requireAuth → requireVerified → requireActive → requireRole`. A missing `requireRole` on
any admin-only route is a security bug, not a style issue (root `CLAUDE.md`).

**Self-protection rules:**
- An admin cannot reject or demote themselves.
- The last active admin cannot be demoted or rejected.
- Self-targeting destructive actions are disabled in the `/users` UI.

## 3. Page — `/users` (admin) (PRD §7.13)

Columns: display name, email with verified badge, Telegram handle, role, status, joined,
last login. Pending rows first.

Actions:
- **Approve** — disabled while unverified, with tooltip
- **Reject** with reason (writes `statusReason`, `statusChangedAt`, `statusChangedBy`)
- **Reinstate** — restores prior role
- **Change role**
- **Resend verification**
- **Verify manually** — requires typed confirmation
- **Issue temporary password**
- **Unlink Telegram**

Self-targeting destructive actions (reject own account, demote self as last admin) are
disabled in the UI and rejected server-side even if called directly.

## 4. API surface

```
GET    /users ?status=&role=&verified=&search=
PATCH  /users/:id { role?, status?, statusReason? }
POST   /users/:id/password/temp          POST /users/:id/email/verify-manually
POST   /users/:id/email/verify/resend    DELETE /users/:id/credentials/telegram
```

These act on the `User` model owned by [`01-identity-auth.md`](./01-identity-auth.md).
`password/temp` returns a random temporary password once, sets `mustChangePassword: true`.
`email/verify-manually` is admin-only, requires a typed confirmation, and records
audit text on the user — it's the documented escape hatch for the pre-Brevo period.

## 5. Acceptance criteria (PRD §11, Status subset + approval gate)

- [ ] An admin cannot approve an unverified user; the endpoint refuses even when called
      directly.
- [ ] Rejecting an active user revokes their refresh tokens; their next refresh fails and
      they land on `/rejected` with the reason.
- [ ] Reinstating restores the prior role and access. The last active admin cannot reject
      or demote themselves.
- [ ] A staff user calling `archive` directly (or any admin-only route) receives 403.

## Notes for implementers

- This doc has no independent data model — it constrains fields already defined on `User`
  in `01-identity-auth.md` §2. Don't duplicate the schema; extend it if a gap is found and
  flag via `CONTRACT-CHANGES.md` per root `CLAUDE.md`.
- The bot notifies linked users on approve/reject/reinstate (`01-identity-auth.md` §9) —
  this doc's actions are what triggers those notifications, not how they're sent.
