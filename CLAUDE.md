# CLAUDE.md

Project memory for the Inventory Manager. Read this before every task.

## What this repo is

A product inventory manager. Two sign-in paths (email + password, Telegram OTP), a category/supplier catalog, and an append-only stock movement ledger that is the sole source of truth for on-hand quantity.

`docs/PRD.md` is the full specification, broken into task-sized sub-PRDs under `docs/prds/` (see `docs/prds/00-overview.md` for the index). When this file and the PRD disagree, **the PRD wins** — but tell me about the conflict rather than silently picking one.

```
/shared      contract: zod schemas, inferred types, error codes, route constants
/server      Express + MongoDB API
/client      React SPA
/docs/PRD.md specification
/docs/prds   specification, decomposed by domain
```

## Two sessions run in parallel

Server work and client work happen in **separate Claude Code sessions at the same time**. Ownership is strict:

| Path                                 | Owner                                   |
| ------------------------------------ | --------------------------------------- |
| `/server/**`                         | server session only                     |
| `/client/**`                         | client session only                     |
| `/docs/**`, `/CLAUDE.md`             | human only                              |
| root `package.json`, `README.md`     | server session only                     |

Never edit a file outside your track. If a task seems to require it, stop and say so.

## The contract is frozen

`/shared` is the API contract: zod schemas, types inferred from them, error codes, and route paths. Both sides import from it. It was written once, deliberately, and both tracks are building against it right now.

**Do not edit `/shared` to make your code compile.** If you believe the contract is wrong or incomplete, append an entry to `CONTRACT-CHANGES.md` describing the problem, the proposed change, and what you're doing in the meantime — then stop and tell me. I'll decide and apply it to both tracks at once. A one-sided contract edit silently breaks the other session.

## Non-negotiable rules

1. **The stock ledger is the source of truth, and every entry has an author.** `recordMovement()` in `server/src/services/stock.service.ts` is the only code in the entire repo that writes `product.quantity`. It requires a real `userId`; there is no system account and no default. The seed script attributes to seeded users.
2. **No negative stock, for anyone**, including admins.
3. **Both auth paths converge on one `issueSession(user, req)`.** Never write cookie-setting or token-signing logic twice.
4. **Never log a plaintext password, OTP, nonce, or token** — not at debug level, not in an error handler. Redact them in any request logger.
5. **zod schemas from `/shared` are the only validation.** Never hand-roll a parallel check that can drift from them.

## Conventions

- TypeScript strict everywhere. No `any` — unknown shapes are `unknown`, then narrowed.
- Types are inferred from zod schemas (`z.infer`), never declared twice.
- Money is `number`, rounded to 2 decimals by one shared formatter. Money totals are computed on the server, never the client.
- Meaningful names over comments. Comment only where a decision is non-obvious.
- Conventional commits, scoped to your track: `feat(server): ...`, `fix(client): ...`.

## Working agreement

- Work one sub-PRD (or a clearly-scoped slice of one) from `docs/prds/` at a time. Its "Acceptance criteria" list is the definition of done.
- **Stop and report at the end of each task.** Say what you built, what you assumed, and anything in the PRD or contract that was ambiguous. Don't start the next task without me.
- At a **checkpoint** (I'll call it out explicitly), stop completely — both sessions merge and integrate before either continues.
- If something is uncovered by the PRD, pick the simplest reasonable option, implement it, and list it under "assumptions" in your report. Ask immediately instead if the choice touches the data model, the token/cookie contract, the credential invariant, or the ledger.

## Commands

```bash
npm run dev      # from /server or /client
npm run test     # vitest
npm run lint
npm run seed     # server only
```
