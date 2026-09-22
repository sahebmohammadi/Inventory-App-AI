import type { StockStatus } from "@inventory/shared";
import { Columns3, Plus } from "lucide-react";

import { SearchInput } from "@/components/SearchInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dropdown, type DropdownOption } from "@/components/Dropdown";
import { useCan } from "@/features/auth/hooks";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

import { TOGGLEABLE_COLUMNS, type ColumnId } from "../lib/columnVisibility";
import { ProductFilterSelects, type ProductFilterSelectsProps } from "./ProductFilterSelects";

const STOCK_STATUS_OPTIONS: DropdownOption<StockStatus>[] = [
  { value: "all", label: "All stock" },
  { value: "in_stock", label: "In stock" },
  { value: "low_stock", label: "Low stock" },
  { value: "out_of_stock", label: "Out of stock" },
];

export interface ProductsToolbarProps extends ProductFilterSelectsProps {
  search: string;
  stockStatus: StockStatus;
  visibleColumns: readonly ColumnId[];
  onSearchChange: (search: string) => void;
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
  const [draft, setDraft] = useDebouncedSearch(search, onSearchChange);
  const canEdit = useCan("products:edit");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          aria-label="Search products"
          placeholder="Search title or SKU"
          value={draft}
          onValueChange={setDraft}
          className="flex-1"
        />
        {canEdit && (
          <Button size="sm" onClick={onAdd}>
            <Plus />
            Add product
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <ProductFilterSelects
          category={category}
          supplier={supplier}
          onCategoryChange={onCategoryChange}
          onSupplierChange={onSupplierChange}
        />
        <Dropdown
          aria-label="Stock status"
          value={stockStatus}
          options={STOCK_STATUS_OPTIONS}
          onValueChange={onStockStatusChange}
        />
        <details className="relative">
          <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm md:h-9">
            <Columns3 className="size-4" />
            Columns
          </summary>
          <fieldset className="absolute right-0 z-10 mt-1 flex min-w-40 flex-col gap-1.5 rounded-lg border bg-popover p-3 shadow-md">
            <legend className="sr-only">Visible columns</legend>
            {TOGGLEABLE_COLUMNS.map((column) => (
              <label key={column.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={visibleColumns.includes(column.id)}
                  onCheckedChange={() => onToggleColumn(column.id)}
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
