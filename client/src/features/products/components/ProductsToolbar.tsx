import type { StockStatus } from "@inventory/shared";
import { Columns3, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useCan } from "@/features/auth/hooks";
import { useCategories, useSuppliers } from "@/features/catalog/hooks";

import { TOGGLEABLE_COLUMNS, type ColumnId } from "../lib/columnVisibility";

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MAX_LENGTH = 100;
const OPTIONS_LIMIT = 100;

export interface ProductsToolbarProps {
  search: string;
  category: string;
  supplier: string;
  stockStatus: StockStatus;
  visibleColumns: readonly ColumnId[];
  onSearchChange: (search: string) => void;
  onCategoryChange: (category: string) => void;
  onSupplierChange: (supplier: string) => void;
  onStockStatusChange: (status: StockStatus) => void;
  onToggleColumn: (id: ColumnId) => void;
  onAdd: () => void;
}

/** Search, the category / supplier / stock filters, column visibility and "Add product". */
export function ProductsToolbar({
  search,
  category,
  supplier,
  stockStatus,
  visibleColumns,
  onSearchChange,
  onCategoryChange,
  onSupplierChange,
  onStockStatusChange,
  onToggleColumn,
  onAdd,
}: ProductsToolbarProps) {
  const [draft, setDraft] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  const canEdit = useCan("products:edit");
  const categories = useCategories({ limit: OPTIONS_LIMIT, sort: "title", order: "asc" });
  const suppliers = useSuppliers({ limit: OPTIONS_LIMIT, sort: "name", order: "asc" });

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
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search products"
            placeholder="Search title or SKU"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={SEARCH_MAX_LENGTH}
            className="pl-8"
          />
        </div>
        {canEdit && (
          <Button size="sm" onClick={onAdd}>
            <Plus />
            Add product
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <NativeSelect aria-label="Category" value={category} onChange={(e) => onCategoryChange(e.target.value)}>
          <option value="">All categories</option>
          {categories.data?.items.map((item) => (
            <option key={item._id} value={item._id}>
              {item.title}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Supplier" value={supplier} onChange={(e) => onSupplierChange(e.target.value)}>
          <option value="">All suppliers</option>
          <option value="unassigned">Unassigned</option>
          {suppliers.data?.items.map((item) => (
            <option key={item._id} value={item._id}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Stock status"
          value={stockStatus}
          onChange={(e) => onStockStatusChange(e.target.value as StockStatus)}
        >
          <option value="all">All stock</option>
          <option value="in_stock">In stock</option>
          <option value="low_stock">Low stock</option>
          <option value="out_of_stock">Out of stock</option>
        </NativeSelect>
        <details className="relative">
          <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm">
            <Columns3 className="size-4" />
            Columns
          </summary>
          <fieldset className="absolute right-0 z-10 mt-1 flex min-w-40 flex-col gap-1.5 rounded-lg border bg-popover p-3 shadow-md">
            <legend className="sr-only">Visible columns</legend>
            {TOGGLEABLE_COLUMNS.map((column) => (
              <label key={column.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={visibleColumns.includes(column.id)}
                  onChange={() => onToggleColumn(column.id)}
                />
                {column.label}
              </label>
            ))}
          </fieldset>
        </details>
      </div>
    </div>
  );
}
