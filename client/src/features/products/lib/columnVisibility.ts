import { useState } from "react";

const STORAGE_KEY = "products.columns";

/** Columns the user can hide; selection, title and actions always stay. */
export const TOGGLEABLE_COLUMNS = [
  { id: "thumbnail", label: "Image" },
  { id: "category", label: "Category" },
  { id: "supplier", label: "Supplier" },
  { id: "costPrice", label: "Cost" },
  { id: "salePrice", label: "Sale" },
  { id: "quantity", label: "Quantity" },
] as const;

export type ColumnId = (typeof TOGGLEABLE_COLUMNS)[number]["id"];

function read(): ColumnId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(stored)) {
      const known = TOGGLEABLE_COLUMNS.map((column) => column.id) as string[];
      return stored.filter((id): id is ColumnId => typeof id === "string" && known.includes(id));
    }
  } catch {
    // Storage blocked or corrupt: fall back to showing everything.
  }
  return TOGGLEABLE_COLUMNS.map((column) => column.id);
}

/** Which toggleable columns are visible, remembered in localStorage (PRD §7.9). */
export function useColumnVisibility() {
  const [visible, setVisible] = useState<ColumnId[]>(read);

  function toggle(id: ColumnId) {
    setVisible((current) => {
      const next = current.includes(id) ? current.filter((c) => c !== id) : [...current, id];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Not persisted; still applies for this visit.
      }
      return next;
    });
  }

  return { visible, toggle, isVisible: (id: ColumnId) => visible.includes(id) };
}
