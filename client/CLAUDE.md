# CLAUDE.md — client track

Read `/CLAUDE.md` and `/docs/PRD.md` (or the relevant sub-PRD under `/docs/prds/`) first. This file covers client-specific rules only.

You own `/client/**`. You never touch `/server` or `/shared`.

## Stack

React + Vite + TypeScript · Tailwind · shadcn/ui · TanStack Query · TanStack Table · react-hook-form + zod (schemas from `/shared`) · axios · sonner · Recharts · MSW + vitest + testing-library.

## You build against mocks, not the server

The server track is being written in parallel and may not exist yet. **MSW handlers in `src/mocks/` are your backend.** They are generated from the `/shared` contract and return contract-shaped data, including the error cases.

- `npm run dev` runs against MSW by default (`VITE_API_MODE=mock`).
- `VITE_API_MODE=live` points at the real server. Use it at checkpoints.
- When a screen needs a response shape MSW doesn't cover, add the handler — mocks are yours to extend. But the _shape_ comes from the contract; if the contract lacks it, that's a `CONTRACT-CHANGES.md` entry, not an invented field.
- Every error path in the contract needs a mock too. A UI that only handles the happy path isn't done.

## Structure

```
src/
  app/          router, providers, layout shell
  components/   shadcn primitives + shared pieces
  features/
    auth/       api.ts  hooks/  components/  pages/
      hooks/    index.ts  queryKeys.ts  useSession.ts  useTelegram.ts
    products/
    movements/
    ...
  lib/          axios instance, formatters, query client
  mocks/        MSW handlers + fixtures
```

One feature folder per domain, each with its own `api.ts`, `hooks/`, components, and pages. No component file over ~200 lines — split it.

`hooks/` holds one file per flow or sub-resource (not one per hook), plus `queryKeys.ts` for the feature's query keys and an `index.ts` barrel that re-exports everything. Consumers import from `"../hooks"`, never from individual hook files.

## Data layer

- **All** server data flows through TanStack Query hooks. No `useEffect` fetching, ever.
- Query keys include every filter that affects the result: `['products', { search, category, supplier, stockStatus, sort, order, page, limit }]`.
- Mutations invalidate precisely: a movement invalidates `products`, `movements`, and `dashboard`.
- The stepper and the adjust-stock modal update optimistically, with rollback plus a toast on failure.
- The axios instance handles cookies (`withCredentials`), the `X-CSRF-Token` header, and the 401 → refresh → retry → redirect chain. Feature code never deals with tokens.
- **Ignore `X-Access-Token` / `X-Refresh-Token` response headers.** They exist for non-browser clients. Reading them into JS would defeat the httpOnly cookies.
- A 403 with `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, or `PASSWORD_CHANGE_REQUIRED` routes to the matching screen instead of showing an error toast.

## Tables

Products, movements, archived, and users use **TanStack Table** with `manualPagination`, `manualSorting`, and `manualFiltering` — the server does the work; the table renders and owns column state (visibility, selection, order). Never sort or filter a fetched page in the browser.

## Forms

react-hook-form + zodResolver, with the schema imported from `/shared` — the same object the server validates against. Map server field errors back onto inputs (`DUPLICATE_SKU` → the SKU field, not a toast).

## Every screen needs four states

Loading (skeletons, not spinners) · empty (with a primary action) · error (with retry) · populated. A screen missing any of them isn't done. Destructive actions use AlertDialog.

## Accessibility

Keyboard-navigable tables and dialogs, focus trapped in modals and restored on close, `aria-sort` on sortable headers, OTP input handling paste and arrow keys, correct `autocomplete` on password fields, status conveyed by text as well as color.

## Definition of done for a client task

- Screens built with all four states, responsive down to mobile
- Wired through TanStack Query hooks; mocks cover success and every contract error
- Forms validated with shared schemas; server errors mapped to fields
- `npm run lint` and `npm run test` clean
- A one-paragraph report: what changed, assumptions made, contract friction encountered
