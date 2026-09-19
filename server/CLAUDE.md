# CLAUDE.md — server track

Read `/CLAUDE.md` and `/docs/PRD.md` (or the relevant sub-PRD under `/docs/prds/`) first. This file covers server-specific rules only.

You own `/server/**` and the root `package.json` and `README.md`. You never touch `/client` or `/shared`.

## Stack

Node.js + Express + TypeScript · MongoDB via Mongoose · zod (from `/shared`) · bcrypt · grammY · vitest + supertest + mongodb-memory-server.

## Layering

```
routes → controllers → services → models
```

- **Routes** wire middleware and nothing else: `requireAuth` → `requireVerified` → `requirePasswordChanged` → `requireActive` → `requirePermission` (composed only via `src/middleware/guards.ts`: `authenticated`, `authorized(permission)`; Gate-exit auth routes use bare `requireAuth`) → `validate(schema)` → controller. Permissions come from `/shared/permissions.ts`; never check a role directly.
- **Controllers** translate HTTP to a service call and back. No business logic, no Mongoose queries beyond a trivial `findById`.
- **Services** hold all logic and are the only layer that touches models. Bot handlers call services too — never models directly.
- **Models** are schema + indexes + hooks. No query helpers with business meaning.

## Hard requirements

- `recordMovement()` is the only writer of `product.quantity`, and takes `userId` as a required parameter. Read PRD §6 before you touch it. The atomic guard, the compensation on failure, and the price snapshots are all requirements.
- Every business route sits behind the full guard chain. A missing `authorized(permission)` is a security bug, not a style issue.
- Every request body passes through `validate()` with a schema imported from `/shared` before reaching a controller.
- All errors thrown are `AppError` with a code from the `/shared` error enum. The central error middleware is the only place that formats a response. No raw Mongoose error ever reaches the client.
- Filtering, sorting, and pagination are done in MongoDB with an index behind them — never by fetching and filtering in Node. Same for dashboard math: aggregation pipelines only.
- Env is loaded and zod-validated at boot; the process exits on a missing or malformed value.

## Response shape

```ts
{ data, meta?: { page, limit, total, totalPages } }
{ error: { code, message, details? } }
```

Set by helpers in `src/lib/response.ts`. Don't build these objects inline in controllers.

## Auth specifics

- `issueSession(user, req)` is the single place tokens are signed and cookies are set. Password login and OTP verification both call it.
- Cookie flags per PRD §3.4. `Secure` only when `NODE_ENV === "production"`.
- Refresh rotation with family-based reuse detection. Reuse revokes the family and returns 401.
- Nonces and OTPs are stored hashed and compared in constant time. `/start` payloads are attacker-controlled — look sessions up by hash, enforce single-use and expiry, and never reveal whether an account exists.

## Tests

Integration over unit. Each task's tests spin up `mongodb-memory-server`, hit real routes through supertest, and mock only the bot's send function. The acceptance criteria in PRD §11 are the test list — when a task claims one, write the test that proves it.

## Definition of done for a server task

- Routes, controller, service, model changes complete and typechecking clean
- Guards and validation in place on every new route
- Integration tests passing for the task's acceptance criteria
- `npm run lint` clean
- A one-paragraph report: what changed, assumptions made, contract friction encountered