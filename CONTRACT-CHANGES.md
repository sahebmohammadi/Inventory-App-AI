# Contract Changes

Problems found in `/shared` while building against it, proposed fixes, and what's being done
in the meantime. `/shared` itself is not edited to resolve these — see root `CLAUDE.md`.

---

## 2026-09-14 — No generic 500 error code

**Problem**: `shared/errors.ts`'s `ERROR_CODES` enum covers 400/401/403/404/409/423/429, but
has no entry for an unexpected server error (500). The server's central error middleware
(`server/src/middleware/errorHandler.ts`) needs to respond with a well-formed
`ErrorEnvelope` for anything that isn't already a known `AppError` (an uncaught exception, a
raw Mongoose error, etc.) — that's the one case the current enum can't express.

**Proposed change**: add `INTERNAL_ERROR: 500` to `ERROR_CODES` in `shared/errors.ts`.

**In the meantime**: `errorHandler.ts`'s fallback branch tags the envelope
`"INTERNAL_ERROR"` (cast past the `ErrorCode` type, since that string isn't a real member
yet) and sets the HTTP status to `500` explicitly rather than via `httpStatusForError()`.
Functionally correct for now; the cast should be removed once the enum gains the entry.
