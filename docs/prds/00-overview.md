# Sub-PRD Index — Product Inventory Manager

Decomposed from `/docs/PRD.md` v1.3. That document remains the source of truth on any
conflict — these files exist to let each domain be read, planned, and implemented
without pulling in the whole 500-line spec. Section numbers in each file (e.g. "PRD §3.4")
refer to the master PRD so you can always trace a requirement back.

## Why these boundaries

The split follows the seams the app already has: identity is a self-contained subsystem
with its own state machine, the catalog (categories/suppliers) is simple reference data,
products + the stock ledger are the core domain with the money and integrity rules, and
the dashboard is a read-only view over the ledger. Users/admin sits on top of identity but
is a distinct capability (who can do what), so it's split out rather than folded in.
Cross-cutting concerns that both `/server` and `/client` depend on — the API envelope,
error codes, env vars, seed data shape — are pulled into their own doc since they define
the `/shared` contract rather than any one feature.

## Sub-PRDs

| # | File | Covers | PRD sections |
|---|------|--------|--------------|
| 1 | [`01-identity-auth.md`](./01-identity-auth.md) | Registration, login, Telegram sign-in, tokens/cookies, email service, verification, password reset, bot transport, abuse controls | §3, §7.1–7.7, parts of §8, §9, §11 |
| 2 | [`02-users-admin.md`](./02-users-admin.md) | Roles/status lifecycle, permissions matrix, admin user management | §3.2 (ref), §4, §7.13, parts of §8, §11 |
| 3 | [`03-catalog.md`](./03-catalog.md) | Categories and suppliers | §5 (Category, Supplier), §7.10, parts of §8, §11 |
| 4 | [`04-products-inventory.md`](./04-products-inventory.md) | Products, the stock movement ledger, stock integrity rules | §5 (Product, StockMovement), §6, §7.9, §7.11, §7.12, parts of §8, §11 |
| 5 | [`05-dashboard-settings.md`](./05-dashboard-settings.md) | Dashboard KPIs/chart/alerts, app settings | §5 (Settings), §7.8, §7.14, parts of §8 |
| 6 | [`06-platform-contract.md`](./06-platform-contract.md) | API envelope, error codes, non-functional requirements, env vars, seed script | §8 (envelope/errors), §9 |

## Cross-cutting invariants (apply to every sub-PRD)

These come from root `/CLAUDE.md` and PRD §1, and no sub-PRD may weaken them:

1. **Stock ledger is the sole source of truth for quantity.** Only `recordMovement()` in
   `server/src/services/stock.service.ts` writes `product.quantity`; it requires a real
   `userId`. See [`04-products-inventory.md`](./04-products-inventory.md).
2. **No negative stock, ever**, including for admins.
3. **One `issueSession(user, req)`.** Password login and Telegram OTP verification both
   call it; no second cookie/token code path. See [`01-identity-auth.md`](./01-identity-auth.md).
4. **Never log plaintext passwords, OTPs, nonces, or tokens.**
5. **`/shared` zod schemas are the only validation** — no hand-rolled parallel checks.

## Goals & non-goals (PRD §2, unchanged, kept here for reference)

**Goals:** always-accurate on-hand quantity fully traceable to who/when/why · two sign-in
methods resolving to one account · a recovery path that doesn't need an awake admin ·
visibility into low stock, inventory value, and suppliers.

**Non-goals for v1:** multi-warehouse stock, purchase/sales orders, invoices, customers ·
barcode scanning, CSV import/export, multi-currency · SSO/OAuth beyond Telegram.

## Suggested build order

1. **Platform contract** (`06`) first — it defines what lands in `/shared` (error codes,
   envelope, env schema) that everything else imports.
2. **Identity & auth** (`01`) — nothing else is reachable without it.
3. **Users & admin** (`02`) and **Catalog** (`03`) can proceed in parallel once `01` is stable.
4. **Products & inventory** (`04`) depends on Catalog (category/supplier refs) and Identity
   (`createdBy` on every movement).
5. **Dashboard & settings** (`05`) reads from the ledger built in `04`.

This order is a suggestion for sequencing work across sessions, not a rule enforced here.
