# CLAUDE.md

Project memory for the Inventory Manager. Read this before every task.

## What this repo is

A product inventory manager. Two sign-in paths (email + password, Telegram OTP), a category/supplier catalog, and an append-only stock movement ledger that is the sole source of truth for on-hand quantity.

`docs/PRD.md` is the full specification, broken into task-sized sub-PRDs under `docs/prds/` (see `docs/prds/00-overview.md` for the index). Those sub-PRDs are further broken into full-stack, session-sized tasks in `tasks/TASKS.md` — that file is the actual work queue; work through it top to bottom. When this file and the PRD disagree, **the PRD wins** — but tell me about the conflict rather than silently picking one.

```
/shared      contract: zod schemas, inferred types, error codes, route constants, permission map
/server      Express + MongoDB API
/client      React SPA
/docs/PRD.md specification
/docs/prds   specification, decomposed by domain
/docs/adr    architecture decision records
/tasks       TASKS.md — the full-stack task queue, checked off as work lands
```

## One session, full-stack, one task at a time

Server and client are built together, in this same session, one task from `tasks/TASKS.md` at a time — not split across two parallel sessions. Ownership is still strict about what's off-limits without saying so first:

| Path                                 | Owner                                   |
| ------------------------------------ | --------------------------------------- |
| `/server/**`, `/client/**`           | this session, per the active task       |
| `/shared/**`                         | **frozen** once Task 0 lands — see contract changes below |
| `/docs/**`, `/CLAUDE.md`             | human only                              |
| root `package.json`, `README.md`     | this session                            |
| `/tasks/TASKS.md`                    | this session — check off tasks as they land, don't rewrite the plan |

Never edit `/docs/**` or this file without being asked. If a task seems to require it, stop and say so.

## The contract is frozen

`/shared` is the API contract: zod schemas, types inferred from them, error codes, and route paths. Both `/server` and `/client` import from it. Task 0 in `tasks/TASKS.md` writes it once, deliberately; every task after that builds against it.

**Do not edit `/shared` to make your code compile.** If you believe the contract is wrong or incomplete, append an entry to `CONTRACT-CHANGES.md` describing the problem, the proposed change, and what you're doing in the meantime — then stop and tell me. I'll decide and apply the change. A silent edit here breaks server and client against each other even in one session, since both sides are typed against the same file.

## Non-negotiable rules

1. **The stock ledger is the source of truth, and every entry has an author.** `recordMovement()` in `server/src/services/stock.service.ts` is the only code in the entire repo that writes `product.quantity`. It requires a real `userId`; there is no system account and no default. The seed script attributes to seeded users.
2. **No negative stock, for anyone**, including admins.
3. **Both auth paths converge on one `issueSession(user, req)`.** Never write cookie-setting or token-signing logic twice.
4. **Never log a plaintext password, OTP, nonce, or token** — not at debug level, not in an error handler. Redact them in any request logger.
5. **zod schemas from `/shared` are the only validation.** Never hand-roll a parallel check that can drift from them.
6. **Access is decided by the permission map in `/shared/permissions.ts`.** Never check a role directly, on the server or the client. Server routes use `authenticated` or `authorized(permission)` from `server/src/middleware/guards.ts`. Only the auth routes for getting out of a Gate use bare `requireAuth`. Guards read the Account from the database, not from the token's claims (`docs/adr/0001`). Rules about a specific record (self-protection, last active admin, the approval gate) belong in services, not in the map.

## Conventions

- TypeScript strict everywhere. No `any` — unknown shapes are `unknown`, then narrowed.
- Types are inferred from zod schemas (`z.infer`), never declared twice.
- Money is `number`, rounded to 2 decimals by one shared formatter. Money totals are computed on the server, never the client.
- Meaningful names over comments. Comment only where a decision is non-obvious.
- Conventional commits, scoped to what actually changed: `feat(server): ...`, `feat(client): ...`, or `feat(server,client): ...` when a task's commit spans both, which is expected — a task in `tasks/TASKS.md` is a full-stack unit of work.

## Working agreement

- Work one task from `tasks/TASKS.md` at a time, top to bottom unless told otherwise. Each task names its server work, client work, and seed-data slice — do all three in the same sitting. Its sub-PRD's "Acceptance criteria" (linked from the task) is the definition of done for anything the task claims to finish.
- Seed data for a model lands in the same task that introduces the model — never deferred to a later "seed everything" pass. `server/src/seed/` is one script, built additively.
- **Stop and report at the end of each task.** Say what you built, what you assumed, and anything in the PRD or contract that was ambiguous. Check the task off in `tasks/TASKS.md`. Don't start the next task without me.
- At a **checkpoint** (I'll call it out explicitly), stop completely for a review before continuing.
- If something is uncovered by the PRD, pick the simplest reasonable option, implement it, and list it under "assumptions" in your report. Ask immediately instead if the choice touches the data model, the token/cookie contract, the credential invariant, or the ledger.

## Commands

```bash
npm run dev      # from /server or /client
npm run test     # vitest
npm run lint
npm run seed     # server only
```

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `CONTEXT.md` plus `docs/adr/`. See `docs/agents/domain.md`.
