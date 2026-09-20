# `/users` is paginated and sorted, not pending-first

PRD §7.13 and sub-PRD 02 §3 both say "Pending rows first". `/users` doesn't do that. It is an ordinary paginated list — newest first by default, sortable by joined date, name or last login — and the approval queue is reached by filtering `status=PENDING`.

Pending-first ordering is a sort key that means something only on page one. With 20 rows a page it answers "who is waiting?" only while fewer than twenty people are, and it costs the list every other question an admin asks it: who joined this week, who has never signed in, who is an admin. Sorting a column then silently keeps pending rows pinned above the sort the admin chose, or drops the pinning and contradicts the spec anyway.

So the intent — *an admin must not miss someone waiting* — is carried by two things that hold on every page and under every sort:

- a **badge on the sidebar's Users item**, showing the number of Accounts in `PENDING`, visible from anywhere in the app;
- a **"Pending (n)" chip in the `/users` toolbar**, which filters to exactly that queue in one click.

Both read the same count, from `GET /users?status=PENDING&limit=1`'s `meta.total`.

## Considered Options

- **Pending-first as a compound sort** (`status === "PENDING"` descending, then the chosen sort). A `$addFields` rank in the aggregation, which is what the first cut of `userList.service.ts` did. It works, but it can't be turned off, it makes every sort the admin picks a secondary sort, and it still hides the twenty-first pending Account on page two.
- **An unpaginated list**, as sub-PRD 02 §4's API sketch implies. Then pending-first is genuinely free. Rejected: every other list in the app is server-paginated (`client/CLAUDE.md`), and an admin list that loads every Account gets slower for exactly the deployments that need it most.

## Consequences

- `userList.service.ts` has no ranking stage; it reuses `findPage` like `/categories` and `/suppliers`.
- The pending count is a second request, not a field on the list response. It's cheap (`limit=1`, read from `meta.total`) and it stays correct whatever the list is currently filtered to.
- The sidebar badge is now load-bearing rather than decorative. If it's ever removed, the ordering question comes back with it.
