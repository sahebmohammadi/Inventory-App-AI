import type { User } from "@inventory/shared";
import { useTable } from "@tanstack/react-table";

import { DataTable, listTableFeatures } from "@/components/DataTable";

import { usersColumns } from "./usersColumns";

/** The `sm`-and-up presentation. `UserCardList` renders the same rows below that. */
export function UsersTable({ users }: { users: User[] }) {
  const table = useTable({
    features: listTableFeatures,
    columns: usersColumns,
    data: users,
    getRowId: (user) => user._id,
  });

  return (
    <DataTable
      table={table}
      caption="Accounts, with the admin actions available for each"
      rowClassName="align-top"
    />
  );
}
