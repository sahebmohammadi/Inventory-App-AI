import { Pagination } from "@/components/Pagination";
import { SM_BREAKPOINT, useMediaQuery } from "@/lib/useMediaQuery";

import { UserCardList } from "../components/UserCardList";
import { UsersLoadError, UsersEmpty, UsersSkeleton } from "../components/UsersListStates";
import { UsersTable } from "../components/UsersTable";
import { UsersToolbar } from "../components/UsersToolbar";
import { useUserListParams, useUsers } from "../hooks";

/** `/users` — the approval queue and account administration (sub-PRD 02 §3). */
export function UsersPage() {
  const listParams = useUserListParams();
  const usersQuery = useUsers(listParams.query);
  const isWide = useMediaQuery(SM_BREAKPOINT);

  let body: React.ReactNode;
  if (usersQuery.isPending) {
    body = <UsersSkeleton />;
  } else if (usersQuery.isError) {
    body = <UsersLoadError onRetry={() => void usersQuery.refetch()} />;
  } else if (usersQuery.data.users.length === 0) {
    body = <UsersEmpty isFiltered={listParams.isFiltered} onClearFilters={listParams.clearFilters} />;
  } else {
    body = (
      <div className="flex flex-col gap-4" aria-busy={usersQuery.isPlaceholderData || undefined}>
        {isWide ? (
          <UsersTable users={usersQuery.data.users} />
        ) : (
          <UserCardList users={usersQuery.data.users} />
        )}
        <Pagination meta={usersQuery.data.meta} onPageChange={listParams.setPage} />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Users</h1>
        <p className="text-sm text-muted-foreground">
          Approve who gets in, set what they can do, and fix the ways they sign in.
        </p>
      </div>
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
      {body}
    </div>
  );
}
