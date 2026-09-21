import type { AccountStatus, Role } from "@inventory/shared";

import { SearchInput } from "@/components/SearchInput";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

import { usePendingUserCount, USER_SORT_PRESETS } from "../hooks";
import type { UserSortPreset, VerifiedFilter } from "../hooks";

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
  const [draft, setDraft] = useDebouncedSearch(search, onSearchChange);
  const pendingCount = usePendingUserCount();

  const pendingFiltered = status === "PENDING";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          aria-label="Search users"
          placeholder="Search name, email or Telegram"
          value={draft}
          onValueChange={setDraft}
          className="flex-1"
        />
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
