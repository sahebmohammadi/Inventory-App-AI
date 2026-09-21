import type { AccountStatus, Role } from "@inventory/shared";

import { SearchInput } from "@/components/SearchInput";
import { Button } from "@/components/ui/button";
import { Dropdown, type DropdownOption } from "@/components/Dropdown";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

import { usePendingUserCount, USER_SORT_PRESETS } from "../hooks";
import type { UserSortPreset, VerifiedFilter } from "../hooks";

const STATUS_OPTIONS: DropdownOption<AccountStatus | "">[] = [
  { value: "", label: "Any status" },
  { value: "PENDING", label: "Pending" },
  { value: "ACTIVE", label: "Active" },
  { value: "REJECTED", label: "Rejected" },
];

const ROLE_OPTIONS: DropdownOption<Role | "">[] = [
  { value: "", label: "Any role" },
  { value: "ADMIN", label: "Admin" },
  { value: "STAFF", label: "Staff" },
];

const VERIFIED_OPTIONS: DropdownOption<VerifiedFilter>[] = [
  { value: "", label: "Any email" },
  { value: "true", label: "Verified" },
  { value: "false", label: "Unverified" },
];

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
        <Dropdown aria-label="Status" value={status} options={STATUS_OPTIONS} onValueChange={onStatusChange} />
        <Dropdown aria-label="Role" value={role} options={ROLE_OPTIONS} onValueChange={onRoleChange} />
        <Dropdown aria-label="Email" value={verified} options={VERIFIED_OPTIONS} onValueChange={onVerifiedChange} />
        <Dropdown
          aria-label="Sort by"
          value={sortPreset}
          options={(Object.keys(USER_SORT_PRESETS) as UserSortPreset[]).map((preset) => ({
            value: preset,
            label: USER_SORT_PRESETS[preset].label,
          }))}
          onValueChange={onSortPresetChange}
        />
      </div>
    </div>
  );
}
