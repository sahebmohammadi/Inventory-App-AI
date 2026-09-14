# Sub-PRD 5 — Dashboard & Settings

Source: `/docs/PRD.md` §5 (Settings), §7.8, §7.14, parts of §8. See
[`00-overview.md`](./00-overview.md) for cross-cutting invariants. Reads from the ledger
defined in [`04-products-inventory.md`](./04-products-inventory.md) — build after it.

## Scope

The read-only reporting surface over the stock ledger, plus the one piece of global mutable
configuration (`Settings`) that both the dashboard and the product list depend on.

## 1. Data model (PRD §5)

### Settings

```
lowStockThreshold (integer ≥ 0, default 10 — global) · currency (default "USD") · updatedAt
```

Single document — no per-category or per-product override in v1. Changing
`lowStockThreshold` re-evaluates low-stock badges app-wide (dashboard alerts and the
`/products` stock-status filter both read this value live, not a cached copy).

## 2. Page — `/` Dashboard (PRD §7.8)

Date range picker: Today · 7d · 30d · This month · Custom, default 30d.

**Current-state KPIs** (not range-bound — always "as of now"):
- Active products
- Total stock value: `Σ (quantity × costPrice)`
- Low stock count
- Out of stock count

**Range KPIs** (bound to the selected date range):
- Inbound value
- Income
- COGS
- Gross profit

**Chart**: Recharts, stock in vs out, bucketed by day (≤31 days) or week for longer ranges,
with a units/value toggle.

**Alert table**: out-of-stock first, then ascending quantity; 10 rows, linking to
`/products?stockStatus=low_stock`.

**Recent movements feed**: shows the acting user per PRD §5's `createdBy` requirement.

All range math (inbound value, income, COGS, gross profit, the chart series) must be
computed as MongoDB aggregation pipelines — never fetched-and-reduced in Node (root
`CLAUDE.md`, and PRD §9's performance requirement).

## 3. Page — `/settings` (admin) (PRD §7.14)

Low-stock threshold and currency. Threshold changes re-evaluate badges app-wide — no manual
refresh needed elsewhere in the client (TanStack Query invalidation on the `settings` key
should cascade to any query that reads `lowStockThreshold`).

## 4. API surface

```
GET    /dashboard/summary ?from=&to=   GET /dashboard/series ?from=&to=&interval=
GET    /dashboard/alerts  ?limit=
GET/PATCH /settings
```

## 5. Notes for implementers

- No acceptance criteria in PRD §11 target this sub-PRD directly, but its correctness is
  implicitly exercised by the Inventory criteria in `04` (e.g. reconcile, price-snapshot
  isolation) — dashboard totals should match what those criteria establish about the
  ledger.
- Currency is single/global — no per-transaction currency, no conversion (Assumption 9,
  PRD §10). Money formatting is one shared server-side formatter per root `CLAUDE.md`
  ("Money totals are computed on the server, never the client").
- `PATCH /settings` is admin-only per the permissions matrix in
  [`02-users-admin.md`](./02-users-admin.md) §2.
