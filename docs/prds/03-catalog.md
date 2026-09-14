# Sub-PRD 3 — Catalog: Categories & Suppliers

Source: `/docs/PRD.md` §5 (Category, Supplier), §7.10, parts of §8/§11. See
[`00-overview.md`](./00-overview.md) for cross-cutting invariants.

## Scope

The two pieces of reference data that products attach to. Deliberately simple — no
archiving, no ledger, no money logic. The only nuance is the deletion guard, since deleting
either one out from under a product would corrupt the movement ledger's attribution chain.

## 1. Data model (PRD §5)

### Category

```
title (required, unique case-insensitive, 2–60) · description (optional, ≤ 500) · timestamps
```

Not archivable. Deletion blocked while any product references it, **including archived
products** → `409 CATEGORY_IN_USE`.

### Supplier

```
name (required, unique case-insensitive, 2–120) · contactPerson (≤ 120) · phone (≤ 32)
telegram (@handle, ≤ 64) · email (validated) · address (≤ 300) · notes (≤ 1000) · timestamps
```

Same deletion rule → `409 SUPPLIER_IN_USE`.

A product's `supplier` is optional (`null` allowed, displays as **Unassigned**, reachable
via `?supplier=unassigned` — see [`04-products-inventory.md`](./04-products-inventory.md)).
Suppliers attach to products, not to individual movements (Assumption 9, PRD §10).

## 2. Pages — `/categories` and `/suppliers` (PRD §7.10)

Matching card grids with search, add/edit dialogs, admin-only delete. Delete surfaces the
`CATEGORY_IN_USE` / `SUPPLIER_IN_USE` error with a link to the filtered product list.
Supplier cards additionally show contact details and a "View products" link.

Both category and supplier pickers must support inline create from within the product form
(see `04`) — the create dialog here and the inline picker should share the same
mutation/validation path, not diverge.

## 3. API surface

```
GET/POST /categories   PATCH/DELETE /categories/:id
GET/POST /suppliers    PATCH/DELETE /suppliers/:id
```

Validation: `title`/`name` uniqueness is case-insensitive — enforce with a collation or a
normalized lowercase index, not just a unique index on the raw string, or `"Snacks"` and
`"snacks"` will both be accepted.

## 4. Acceptance criteria (PRD §11, relevant subset)

- [ ] Deleting an in-use category or supplier returns 409 and the record survives.

## Notes for implementers

- Permissions: create/edit is Admin + Staff; delete is Admin-only — see the matrix in
  [`02-users-admin.md`](./02-users-admin.md) §2.
- This is the lowest-risk sub-PRD to build first alongside identity, since it has no
  dependency on the stock ledger and unblocks product creation in `04`.
