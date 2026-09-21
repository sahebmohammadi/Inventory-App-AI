import type { User } from "@inventory/shared";

import { RoleBadge, StatusBadge } from "@/components/AccountBadges";

import { lastLoginLabel, shortDate } from "../lib/userFormats";

import { TelegramHandle, VerifiedBadge } from "./UserBadges";
import { UserRowActions } from "./UserRowActions";

/** The below-`sm` presentation of the same rows: one card each, the same actions menu. */
export function UserCardList({ users }: { users: User[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {users.map((user) => (
        <li key={user._id}>
          <article aria-label={user.displayName} className="flex flex-col gap-2 rounded-xl border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium">{user.displayName}</p>
                <p className="text-sm break-all text-muted-foreground">{user.email}</p>
              </div>
              <UserRowActions target={user} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge status={user.status} />
              <RoleBadge role={user.role} />
              <VerifiedBadge emailVerified={user.emailVerified} />
            </div>
            {user.status === "REJECTED" && user.statusReason && (
              <p className="text-xs text-muted-foreground">{user.statusReason}</p>
            )}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <div className="flex gap-1">
                <dt>Telegram:</dt>
                <dd>
                  <TelegramHandle user={user} />
                </dd>
              </div>
              <div className="flex gap-1">
                <dt>Joined:</dt>
                <dd>{shortDate(user.createdAt)}</dd>
              </div>
              <div className="flex gap-1">
                <dt>Last login:</dt>
                <dd>{lastLoginLabel(user.lastLoginAt)}</dd>
              </div>
            </dl>
          </article>
        </li>
      ))}
    </ul>
  );
}
