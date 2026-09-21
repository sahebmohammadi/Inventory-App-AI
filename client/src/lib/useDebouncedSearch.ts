import { useEffect, useState } from "react";

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * What's typed in a search box, committed through `onCommit` once typing pauses. Follows `value`
 * when it changes from outside (the back button, a shared link, "Clear filters").
 */
export function useDebouncedSearch(value: string, onCommit: (next: string) => void) {
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);

  if (value !== syncedValue) {
    setSyncedValue(value);
    setDraft(value);
  }

  useEffect(() => {
    if (draft.trim() === value) return;
    const timer = setTimeout(() => onCommit(draft), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, value, onCommit]);

  return [draft, setDraft] as const;
}
