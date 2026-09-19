# Task Breakdown — Full-Stack, Single-Session

Derived from `docs/PRD.md` v1.3 and the sub-PRDs under `docs/prds/`. Each task bundles the
server work, the client work, and the seed data for whichever model it introduces, so it
can be built end-to-end in one sitting and checked off here when done.

**Workflow note:** this breakdown assumes one session implements both `/client` and
`/server` per task, which differs from the "two parallel sessions" model described in root
`/CLAUDE.md`. That file is human-owned; update it if this is the workflow going forward.

**Seeding rule:** seed data for a model is written in the same task that introduces the
model — never deferred to a final "seed everything" task. `server/src/seed/` is one script
assembled additively, phase by phase.

Sub-PRD references: [`00-overview`](../docs/prds/00-overview.md) ·
[`01-identity-auth`](../docs/prds/01-identity-auth.md) ·
[`02-users-admin`](../docs/prds/02-users-admin.md) · [`03-catalog`](../docs/prds/03-catalog.md) ·
[`04-products-inventory`](../docs/prds/04-products-inventory.md) ·
[`05-dashboard-settings`](../docs/prds/05-dashboard-settings.md) ·
[`06-platform-contract`](../docs/prds/06-platform-contract.md)

---

## Phase 0 — Contract bootstrap

Blocks everything else. Sub-PRD: `06`.

- [x] **Task 0 — `/shared` + empty scaffolding**
  - Server: zod schemas per domain, `z.infer` types, error-code enum, route constants,
    response-envelope helpers in `/shared`. Empty Express app (helmet, CORS, error
    middleware) reading from it.
  - Client: axios instance + TanStack Query client reading routes from `/shared`.
  - Seed: none (no models yet).
  - Done: both apps boot against a contract with nothing implemented yet.

## Phase 1 — Identity & Auth

Sub-PRD: `01`. Nothing else is reachable without this.

- [x] **Task 1a — Email/password auth**
  - Server: `User` model + credential invariant (pre-save hook), register/login/
    change-password, `issueSession(user, req)`, cookies + CSRF.
  - Client: `/login` (email tab), `/register`.
  - Seed: the 6 named users, inserted directly (not via HTTP) —
    ADMIN active+verified (both credentials) · STAFF active+verified (password only) ·
    STAFF active+verified (fake seed-only `telegramId`) · STAFF pending+verified ·
    STAFF pending+unverified · STAFF rejected. Passwords pre-hashed, bcrypt cost 12.

- [x] **Task 1b — Telegram sign-in**
  - Server: `AuthSession` state machine, bot long-polling handler, OTP issue/verify.
  - Client: Telegram tab (deep link/QR/OTP input), profile-completion step,
    email-confirm-link page.
  - Seed: none new — exercise manually against the Task 1a users.

- [x] **Task 1c — Email service + verification/reset**
  - Server: `EmailService` (console + smtp adapters), verification + password-reset
    endpoints, abuse-control rate limits.
  - Client: `/verify-email`, `/pending`, `/rejected`, `/forgot-password`,
    `/reset-password`, `/change-password`.
  - Seed: none new.

- [x] **Task 1c½ — App shell**
  - Server: none.
  - Client: sidebar + topbar per PRD §7, mobile drawer, `AuthLayout`/`AppLayout` split,
    placeholder routes for every nav target.
  - Seed: none new.

- [x] **Task 1c¾ — Route guards and `/app` base path**
  - Server: none.
  - Client: signed-in pages move under `/app/*`; route middleware keeps Guests off app and Gate
    screens (`/login?next=`), signed-in people off guest-only pages, Accounts with a Gate on their
    Gate screen, and STAFF off admin pages (in-shell "no access").
  - Seed: none new.

- [x] **Task 1d — Profile & sessions**
  - Server: credential add/unlink endpoints, active-sessions listing, logout-all.
  - Client: `/profile` (credential panel, sessions list, sign-out-everywhere).
  - Seed: none new.

## Phase 2 — Catalog

Sub-PRD: `03`. Simplest domain; unblocks products.

- [x] **Task 2 — Categories & Suppliers**
  - Server: `Category`/`Supplier` models (case-insensitive uniqueness), CRUD routes,
    in-use delete guard.
  - Client: `/categories`, `/suppliers` card grids, shared inline-create dialog (reused
    later by the product form).
  - Seed: 6 categories, 8 suppliers with realistic contact fields.

## Phase 3 — Users & Admin

Sub-PRD: `02`. Depends on `01`.

- [ ] **Task 3 — Role/status & admin actions**
  - Server: guard chain (`requireVerified → requireActive → requireRole`),
    self-protection rules, admin user-management routes.
  - Client: `/users` admin page — approve/reject/reinstate/change-role/resend/
    verify-manually/temp-password/unlink-telegram.
  - Seed: none new — surfaces the status variety already seeded in Task 1a.

## Phase 4 — Products & Stock Ledger

Sub-PRD: `04`. Depends on `01` + `03`. Highest risk — get the integrity rules right first.

- [ ] **Task 4a — Product/StockMovement models + `recordMovement()`**
  - Server: `Product` + `StockMovement` models, `recordMovement()` service (atomicity
    guard, no-negative-stock, price snapshots), `/admin/reconcile`.
  - Seed: ~60 products (several `supplier: null`) referencing Task 2's categories/
    suppliers, each given an opening-balance RECEIVE via `recordMovement()` itself.

- [ ] **Task 4b — Product list & form**
  - Server: `/products` CRUD (filter/sort/paginate, bulk-supplier-assign,
    archive/restore).
  - Client: `/products` table (TanStack Table, server-driven), product form (inline
    category/supplier create).
  - Seed: none new — Task 4a's products populate this.

- [ ] **Task 4c — Movement-writing UI**
  - Client: inline stepper (debounced/coalesced), adjust-stock modal, stock-history modal.
  - Seed: ~400 additional movements over 90 days, attributed across seeded users, via
    `recordMovement()`.

- [ ] **Task 4d — Ledger & archive pages**
  - Client: `/movements` read-only ledger, `/archived` page.
  - Seed: archive 1-2 seeded products (`archivedBy` set).

## Phase 5 — Dashboard & Settings

Sub-PRD: `05`. Reads the ledger from Phase 4.

- [ ] **Task 5a — Settings**
  - Server: `Settings` model, `GET/PATCH /settings`.
  - Client: `/settings` page.
  - Seed: the single Settings document (`lowStockThreshold: 10`, `currency: "USD"`).

- [ ] **Task 5b — Dashboard**
  - Server: aggregation pipelines for summary/series/alerts.
  - Client: `/` dashboard (KPIs, Recharts chart, alert table, recent-movements feed).
  - Seed: none new — Task 4c's movements already produce a real chart.

## Phase 6 — Final pass

- [ ] **Task 6 — Fresh seed run + acceptance walkthrough**
  - Run `npm run seed` against an empty database, proving the incrementally-built script
    works end to end in one shot.
  - Manually walk every acceptance checkbox in `docs/PRD.md` §11 against the result.

---

## Sequencing notes

- Phase 0 blocks all others.
- Phase 1 blocks everything after it (identity gates every business route).
- Phases 2 and 3 can happen in either order once Phase 1 is stable.
- Phase 4 needs both Phase 1 (`createdBy`) and Phase 2 (category/supplier refs).
- Phase 5 needs Phase 4's ledger to have real data to aggregate.
