# Guards read the Account from the database, not from the access token

Access tokens live 15 minutes and carry `role`, `status`, `emailVerified` and `mustChangePassword`. If the guard chain trusted those claims, a demoted admin would keep admin rights until the token expired. Revoking refresh tokens doesn't help there, and the PRD doesn't revoke on demotion anyway. So `requireAuth` verifies the token, then loads the Account by `_id` on every request, and every later guard reads that document. The token proves who you are, and the database says what you may do. Role and status changes take effect on the very next request.

## Considered Options

- **Trust the claims, rely on refresh revocation + the 15-minute TTL.** Zero extra queries. But up to 15 minutes of stale admin access after a demotion, and after a rejection too until the access token lapses.
- **Trust the claims, revoke on every role/status change.** Still leaves a 15-minute window, because revocation only stops the *next refresh*.

## Consequences

- One indexed `findById` per authenticated request. That's acceptable at this app's scale.
- The claims stay in the token for the client's convenience, but server code must not branch on them. Use `req.account`, and use `req.user` only for `sub` and `jti`.
