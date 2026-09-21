import { ListBody, PageHeader } from "@/components/ListPage";
import { clearFiltersAction, ListEmpty, ListSkeleton } from "@/components/ListStates";
import { Pagination } from "@/components/Pagination";
import { SM_BREAKPOINT, useMediaQuery } from "@/lib/useMediaQuery";

import { UserCardList } from "../components/UserCardList";
import { UsersTable } from "../components/UsersTable";
import { UsersToolbar } from "../components/UsersToolbar";
import { useUserListParams, useUsers } from "../hooks";

/** `/users` — the approval queue and account administration (sub-PRD 02 §3). */
export function UsersPage() {
  const listParams = useUserListParams();
  const usersQuery = useUsers(listParams.query);
  const isWide = useMediaQuery(SM_BREAKPOINT);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title="Users"
        description="Approve who gets in, set what they can do, and fix the ways they sign in."
      />
      <UsersToolbar
        search={listParams.search}
        status={listParams.status}
        role={listParams.role}
        verified={listParams.verified}
        sortPreset={listParams.sortPreset}
        onSearchChange={listParams.setSearch}
        onStatusChange={listParams.setStatus}
        onRoleChange={listParams.setRole}
        onVerifiedChange={listParams.setVerified}
        onSortPresetChange={listParams.setSortPreset}
      />
      <ListBody
        query={usersQuery}
        what="users"
        skeleton={<ListSkeleton label="Loading users" itemClassName="h-14 w-full rounded-lg" />}
        isEmpty={(page) => page.users.length === 0}
        // With no filters there is always at least the signed-in admin, so the only empty is a filtered one.
        empty={
          <ListEmpty
            message={listParams.isFiltered ? "No users match these filters." : "No users yet."}
            action={clearFiltersAction(listParams.isFiltered, listParams.clearFilters)}
          />
        }
      >
        {(page) => (
          <>
            {isWide ? <UsersTable users={page.users} /> : <UserCardList users={page.users} />}
            <Pagination meta={page.meta} onPageChange={listParams.setPage} />
          </>
        )}
      </ListBody>
    </div>
  );
}
