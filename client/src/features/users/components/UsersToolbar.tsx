import type { AccountStatus, Role } from "@inventory/shared";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

import { usePendingUserCount, USER_SORT_PRESETS } from "../hooks";
import type { UserSortPreset, VerifiedFilter } from "../hooks";

const SEARCH_DEBOUNCE_MS = 300;
/** `userQuerySchema` rejects a longer term with a 400, which would read as "could not load users". */
const SEARCH_MAX_LENGTH = 100;

export interface UsersToolbarProps {
  search: string;
  status: AccountStatus | "";
  role: Role | "";
  verified: VerifiedFilter;
  sortPreset: UserSortPreset;
  onSearchChange: (search: string) => void;
  onStatusChange: (status: AccountStatus | "") => void;
  onRoleChange: (role: Role | "") => void;
  onVerifiedChange: (verified: VerifiedFilter) => void;
  onSortPresetChange: (preset: UserSortPreset) => void;
}

/**
 * Search, the three filters and the sort order, all mirrored into the URL by the caller. The
 * "Pending" chip is the approval queue: one click filters to the Accounts waiting, which is how
 * this list surfaces them instead of sorting them to the top (docs/adr/0002).
 */
export function UsersToolbar({
  search,
  status,
  role,
  verified,
  sortPreset,
  onSearchChange,
  onStatusChange,
  onRoleChange,
  onVerifiedChange,
  onSortPresetChange,
}: UsersToolbarProps) {
  const [draft, setDraft] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  const pendingCount = usePendingUserCount();

  // Follows the URL when it changes from outside (back button, a shared link).
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    setDraft(search);
  }

  useEffect(() => {
    if (draft.trim() === search) return;
    const timer = setTimeout(() => onSearchChange(draft), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, search, onSearchChange]);

  const pendingFiltered = status === "PENDING";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search users"
            placeholder="Search name, email or Telegram"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={SEARCH_MAX_LENGTH}
            className="pl-8"
          />
        </div>
        {pendingCount.data !== undefined && pendingCount.data > 0 && (
          <Button
            variant={pendingFiltered ? "default" : "outline"}
            size="sm"
            aria-pressed={pendingFiltered}
            onClick={() => onStatusChange(pendingFiltered ? "" : "PENDING")}
          >
            Pending ({pendingCount.data})
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <NativeSelect
          aria-label="Status"
          value={status}
          onChange={(event) => onStatusChange(event.target.value as AccountStatus | "")}
        >
          <option value="">Any status</option>
          <option value="PENDING">Pending</option>
          <option value="ACTIVE">Active</option>
          <option value="REJECTED">Rejected</option>
        </NativeSelect>
        <NativeSelect
          aria-label="Role"
          value={role}
          onChange={(event) => onRoleChange(event.target.value as Role | "")}
        >
          <option value="">Any role</option>
          <option value="ADMIN">Admin</option>
          <option value="STAFF">Staff</option>
        </NativeSelect>
        <NativeSelect
          aria-label="Email"
          value={verified}
          onChange={(event) => onVerifiedChange(event.target.value as VerifiedFilter)}
        >
          <option value="">Any email</option>
          <option value="true">Verified</option>
          <option value="false">Unverified</option>
        </NativeSelect>
        <NativeSelect
          aria-label="Sort by"
          value={sortPreset}
          onChange={(event) => onSortPresetChange(event.target.value as UserSortPreset)}
        >
          {(Object.keys(USER_SORT_PRESETS) as UserSortPreset[]).map((preset) => (
            <option key={preset} value={preset}>
              {USER_SORT_PRESETS[preset].label}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}
