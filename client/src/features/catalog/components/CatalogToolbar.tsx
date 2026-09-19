import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

import { SORT_PRESETS, type SortPreset } from "../hooks";

const SEARCH_DEBOUNCE_MS = 300;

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
  const [draft, setDraft] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);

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

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="pl-8"
        />
      </div>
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
