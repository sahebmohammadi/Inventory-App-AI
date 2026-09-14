# Sub-PRD 4 — Products & Stock Ledger

Source: `/docs/PRD.md` §5 (Product, StockMovement), §6, §7.9, §7.11, §7.12, parts of
§8/§11. See [`00-overview.md`](./00-overview.md) for cross-cutting invariants — this is
where those invariants (single write path, no negative stock, mandatory attribution) are
implemented. Depends on [`03-catalog.md`](./03-catalog.md) for `category`/`supplier` refs
and [`01-identity-auth.md`](./01-identity-auth.md) for `createdBy`.

## Scope

The core domain: products, the append-only movement ledger that is the sole source of
truth for on-hand quantity, and the pages/endpoints that read and write them. This is the
highest-risk sub-PRD — get the integrity rules right before building UI on top of them.

## 1. Data model (PRD §5)

### Product

```
title       required, 2–120
sku         required, unique, uppercase, trimmed
category    required, ref Category
supplier    optional, ref Supplier | null
unit        enum PCS | KG | G | L | BOX | PACK, default PCS
costPrice   required, ≥ 0
salePrice   required, ≥ 0
quantity    integer ≥ 0, system-maintained projection (§2 below)
imageUrl    optional
archivedAt  Date | null       archivedBy ref User | null
createdBy   required, ref User
timestamps
```

`quantity` is **never writable through the product API** — an opening balance is a RECEIVE
movement, not a field set on create. `PATCH /products/:id` with `quantity` in the body is
silently ignored (rejected, not erroring — see acceptance criteria). Null supplier displays
as **Unassigned**, reachable via `?supplier=unassigned`.

Indexes: `{ sku: 1 } unique` · `{ category: 1, archivedAt: 1 }` ·
`{ supplier: 1, archivedAt: 1 }` · `{ archivedAt: 1, quantity: 1 }` · text on `title` + `sku`.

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

**Attribution is mandatory.** Every entry point (adjust modal, inline stepper, opening
balances, seed script) goes through `recordMovement()`, which requires `userId`.
`createdBy` is populated (`displayName`, `email`, `role`) and shown in the history modal,
the ledger, and the recent-movements feed; drives `?user=`.

Indexes: `{ product: 1, createdAt: -1 }` · `{ createdAt: -1 }` · `{ type: 1, createdAt: -1 }` ·
`{ createdBy: 1, createdAt: -1 }`.

**Derived money** (never stored beyond the snapshot, computed on read):
- RECEIVE → `inboundValue = delta × unitCost`
- SHIP → `income = |delta| × unitPrice`, `cogs = |delta| × unitCost`
- ADJUSTMENT → `valueDelta = delta × unitCost`

## 2. Stock integrity rules (PRD §6) — the non-negotiable core

1. **One write path.** `recordMovement({ productId, type, quantity, reason, note, userId })`
   in `server/src/services/stock.service.ts` is the *only* code that writes
   `product.quantity`. `userId` is required — no default, no system account.
2. **No negative stock, for anyone.** A SHIP or negative ADJUSTMENT taking on-hand below
   zero → `409 INSUFFICIENT_STOCK` with current on-hand, surfaced inline in the modal.
3. **Atomicity:**
   ```js
   Product.findOneAndUpdate(
     { _id, archivedAt: null, quantity: { $gte: shipQty } },
     { $inc: { quantity: delta } },
     { new: true },
   );
   ```
   `null` result means the guard failed → reject. If the movement insert throws afterward,
   compensate by reversing the `$inc`. On a replica set, use a transaction instead of the
   compensating-write pattern.
4. **`quantity` is a projection**, not authoritative state. `GET /api/admin/reconcile`
   recomputes `Σ delta` per product and reports mismatches; `?fix=true` repairs.
5. **Archived products are frozen** → any movement attempt on one returns
   `409 PRODUCT_ARCHIVED`.
6. **Price snapshots** are copied at write time; editing `costPrice`/`salePrice` never
   changes historical financials.

## 3. Pages

### `/products` (PRD §7.9)

TanStack Table, `manualPagination` + `manualSorting` + `manualFiltering` (server does the
work — see [`06-platform-contract.md`](./06-platform-contract.md) for the performance
requirement behind this).

Header: search (title or SKU, debounced 300ms) · category filter · supplier filter with
**Unassigned** · stock status (`all` · `in_stock` · `low_stock` · `out_of_stock`, where out
is `quantity === 0`, low is `0 < quantity ≤ lowStockThreshold`) · column visibility
persisted to localStorage · "Add product".

Columns: selection · thumbnail · title + SKU (sortable) · category · supplier · cost · sale
(sortable) · quantity + unit + badge (sortable) · stepper · actions. Server-side
single-column sort with `aria-sort`, default `createdAt` desc, pagination at 20 with
20/50/100 options.

Bulk "Assign supplier" over selected rows (`PATCH /products/bulk/supplier`).

**Inline stepper**: `+` = RECEIVE 1, `−` = SHIP 1, debounced 500ms and **coalesced into one
movement** (five fast clicks → one RECEIVE of +5, not five), optimistic with rollback, `−`
disabled at 0.

Row actions:
- **Edit** — product fields, not quantity
- **Adjust stock** — Receive/Ship/Adjustment, live resulting on-hand, submit blocked below
  zero
- **Stock history** — 10/page, filterable by type, shows the acting user
- **Archive** (admin only) — records `archivedBy`

**Product form**: title, SKU, category (searchable, inline create), supplier (searchable,
clearable, inline create), unit, cost price, sale price, image URL with preview. On create
only: an optional opening quantity, which writes a RECEIVE attributed to the creator — it
is not a field on the product document.

### `/movements` (PRD §7.11)

Read-only ledger, newest first, 25/page. Filters: product, type, user, date range. Columns:
date+time, product + SKU, type badge, signed quantity, resulting balance, unit cost, unit
price, value, reason/note, user. Summary strip: units in, units out, inbound value, income
for the active filter.

### `/archived` (PRD §7.12)

Archived products with search and category/supplier filters. Restore (admin) and read-only
history.

## 4. API surface

```
GET    /products    ?search=&category=&supplier=&stockStatus=&sort=&order=&page=&limit=&archived=
POST   /products    (optional openingQuantity)
GET    /products/:id    PATCH /products/:id   (quantity in body → rejected)
POST   /products/:id/archive    POST /products/:id/restore
PATCH  /products/bulk/supplier  { productIds, supplierId }
GET    /products/:id/movements  ?type=&page=&limit=

GET    /movements   ?product=&type=&user=&from=&to=&page=&limit=   → + totals
POST   /movements   { productId, type, quantity, reason?, note? }

GET    /admin/reconcile ?fix=true
```

## 5. Acceptance criteria (PRD §11, Inventory subset)

- [ ] No code path can write a movement with a null `createdBy`; ledger, history modal, and
      feed all show the acting user, and `?user=` filters correctly.
- [ ] Creating a product with an opening quantity of 25 produces exactly one RECEIVE of +25
      attributed to the creator.
- [ ] `PATCH /products/:id` with `quantity` in the body does not change the quantity.
- [ ] Shipping 10 from a product with 4 on hand returns 409 with `onHand: 4`; quantity
      unchanged.
- [ ] Five fast `+` clicks produce one RECEIVE of +5.
- [ ] A staff user can adjust stock; a staff user calling `archive` directly receives 403.
- [ ] Editing a sale price does not alter income totals for prior shipments.
- [ ] `?supplier=unassigned` is exact; bulk-assign clears rows from that filter.
- [ ] Archiving hides the product, keeps its history, records `archivedBy`, rejects new
      movements with 409.
- [ ] `GET /admin/reconcile` reports zero mismatches after the seed and after 200 scripted
      random movements.
- [ ] Category + supplier + low-stock + search combined, then sorted by quantity, returns a
      correct paginated set that survives a refresh.

## Notes for implementers

- Staff can record manual adjustments — the required `reason` plus mandatory attribution is
  the control, not a permission gate (Assumption 7, PRD §10).
- `lowStockThreshold` and `currency` come from `Settings`, owned by
  [`05-dashboard-settings.md`](./05-dashboard-settings.md); don't hardcode the threshold
  here.
- This sub-PRD is the one most worth writing integration tests for first (root
  `CLAUDE.md`: "integration over unit" for the server track) — the atomicity guard in §2.3
  is easy to get subtly wrong under concurrent requests.
