import { Plus } from "lucide-react";

import { SearchInput } from "@/components/SearchInput";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

import { SORT_PRESETS, type SortPreset } from "../hooks";

interface CatalogToolbarProps {
  searchLabel: string;
  search: string;
  onSearchChange: (search: string) => void;
  sortPreset: SortPreset;
  onSortPresetChange: (preset: SortPreset) => void;
  addLabel: string;
  /** Hidden when the Account can't add records. */
  onAdd?: () => void;
}

/** Search (debounced 300 ms), the "Sort by" select, and the add button above a catalog grid. */
export function CatalogToolbar({
  searchLabel,
  search,
  onSearchChange,
  sortPreset,
  onSortPresetChange,
  addLabel,
  onAdd,
}: CatalogToolbarProps) {
  const [draft, setDraft] = useDebouncedSearch(search, onSearchChange);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <SearchInput
        aria-label={searchLabel}
        placeholder={searchLabel}
        value={draft}
        onValueChange={setDraft}
        className="flex-1"
      />
      <div className="flex gap-2">
        <NativeSelect
          aria-label="Sort by"
          value={sortPreset}
          onChange={(event) => onSortPresetChange(event.target.value as SortPreset)}
          className="flex-1 sm:flex-none"
        >
          {(Object.keys(SORT_PRESETS) as SortPreset[]).map((preset) => (
            <option key={preset} value={preset}>
              {SORT_PRESETS[preset].label}
            </option>
          ))}
        </NativeSelect>
        {onAdd && (
          <Button onClick={onAdd}>
            <Plus />
            {addLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
