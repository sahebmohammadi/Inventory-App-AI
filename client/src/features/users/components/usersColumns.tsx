import type { User } from "@inventory/shared";
import { createColumnHelper } from "@tanstack/react-table";

import type { ListTableFeatures } from "@/components/DataTable";
import { RoleBadge, StatusBadge } from "@/components/AccountBadges";

import { lastLoginLabel, shortDate } from "../lib/userFormats";

import { TelegramHandle, VerifiedBadge } from "./UserBadges";
import { UserRowActions } from "./UserRowActions";

const helper = createColumnHelper<ListTableFeatures, User>();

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
