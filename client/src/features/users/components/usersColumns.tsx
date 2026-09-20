import type { User } from "@inventory/shared";
import { createColumnHelper, tableFeatures } from "@tanstack/react-table";

import { lastLoginLabel, shortDate } from "../lib/userFormats";
import { RoleBadge, StatusBadge, TelegramHandle, VerifiedBadge } from "./UserBadges";
import { UserRowActions } from "./UserRowActions";

/**
 * No sorting or pagination feature is registered: the server does both, and a table that could
 * reorder the page in the browser would disagree with the `meta` under it (client/CLAUDE.md).
 */
export const usersTableFeatures = tableFeatures({});

const helper = createColumnHelper<typeof usersTableFeatures, User>();

/** The columns of PRD §7.13, in its order. */
export const usersColumns = helper.columns([
  helper.accessor("displayName", {
    header: "Name",
    cell: ({ getValue }) => <span className="font-medium">{getValue()}</span>,
  }),
  helper.accessor("email", {
    header: "Email",
    cell: ({ row, getValue }) => (
      <div className="flex flex-col items-start gap-1">
        <span className="break-all">{getValue()}</span>
        <VerifiedBadge emailVerified={row.original.emailVerified} />
      </div>
    ),
  }),
  helper.display({
    id: "telegram",
    header: "Telegram",
    cell: ({ row }) => <TelegramHandle user={row.original} />,
  }),
  helper.accessor("role", {
    header: "Role",
    cell: ({ getValue }) => <RoleBadge role={getValue()} />,
  }),
  helper.accessor("status", {
    header: "Status",
    cell: ({ row, getValue }) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge status={getValue()} />
        {row.original.status === "REJECTED" && row.original.statusReason && (
          <span className="text-xs text-muted-foreground">{row.original.statusReason}</span>
        )}
      </div>
    ),
  }),
  helper.accessor("createdAt", {
    header: "Joined",
    cell: ({ getValue }) => shortDate(getValue()),
  }),
  helper.accessor("lastLoginAt", {
    header: "Last login",
    cell: ({ getValue }) => lastLoginLabel(getValue()),
  }),
  helper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <UserRowActions target={row.original} />
      </div>
    ),
  }),
]);
