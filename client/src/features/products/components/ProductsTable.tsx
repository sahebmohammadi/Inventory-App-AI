import type { ProductListItem } from "@inventory/shared";
import { useTable } from "@tanstack/react-table";
import { useMemo } from "react";

import { DataTable, listTableFeatures } from "@/components/DataTable";

import { TOGGLEABLE_COLUMNS, type ColumnId } from "../lib/columnVisibility";
import {
  productsColumns,
  type ProductsSelectionState,
  type ProductsSortState,
} from "./productsColumns";

const TOGGLEABLE_IDS: readonly string[] = TOGGLEABLE_COLUMNS.map((column) => column.id);

/** The status badge has no toggle of its own; it shows and hides with the quantity it describes. */
const VISIBILITY_KEY: Partial<Record<string, ColumnId>> = { stockStatus: "quantity" };

interface ProductsTableProps extends ProductsSortState {
  products: ProductListItem[];
  visibleColumns: readonly ColumnId[];
  selected: ProductsSelectionState["selected"];
  onToggleSelected: ProductsSelectionState["onToggle"];
  onToggleAll: ProductsSelectionState["onSetMany"];
}

export function ProductsTable({
  products,
  sort,
  order,
  onToggleSort,
  visibleColumns,
  selected,
  onToggleSelected,
  onToggleAll,
}: ProductsTableProps) {
  const columns = useMemo(
    () =>
      productsColumns(
        { sort, order, onToggleSort },
        {
          pageIds: products.map((product) => product._id),
          selected,
          onToggle: onToggleSelected,
          onSetMany: onToggleAll,
        },
      ),
    [sort, order, onToggleSort, products, selected, onToggleSelected, onToggleAll],
  );
  const table = useTable({
    features: listTableFeatures,
    columns,
    data: products,
    getRowId: (product) => product._id,
  });

  const isColumnVisible = (id: string) => {
    const key = VISIBILITY_KEY[id] ?? id;
    return !TOGGLEABLE_IDS.includes(key) || visibleColumns.includes(key as ColumnId);
  };

  return (
    <DataTable
      table={table}
      caption="Products, with the actions available for each"
      isColumnVisible={isColumnVisible}
    />
  );
}
