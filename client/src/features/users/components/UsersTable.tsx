import type { User } from "@inventory/shared";
import { useTable } from "@tanstack/react-table";

import { usersColumns, usersTableFeatures } from "./usersColumns";

/** The `sm`-and-up presentation. `UserCardList` renders the same rows below that. */
export function UsersTable({ users }: { users: User[] }) {
  const table = useTable({ features: usersTableFeatures, columns: usersColumns, data: users });

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <caption className="sr-only">Accounts, with the admin actions available for each</caption>
        <thead className="border-b bg-muted/40 text-left">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id} scope="col" className="px-3 py-2 font-medium">
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="align-top">
              {row.getAllCells().map((cell) => (
                <td key={cell.id} className="px-3 py-2">
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
