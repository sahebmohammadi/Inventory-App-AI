import type { ProductListItem, ProductSort } from "@inventory/shared";
import { createColumnHelper } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import type { DataColumnMeta, ListTableFeatures } from "@/components/DataTable";
import { Money } from "@/components/Money";
import { Checkbox } from "@/components/ui/checkbox";

import { ProductCell, ProductThumbnail } from "./productCells";
import { ProductRowActions } from "./ProductRowActions";
import { StockBadge } from "./StockBadge";
import { StockStepper } from "./StockStepper";

const helper = createColumnHelper<ListTableFeatures, ProductListItem>();

export interface ProductsSortState {
  sort: ProductSort;
  order: "asc" | "desc";
  onToggleSort: (column: ProductSort) => void;
}

export interface ProductsSelectionState {
  /** The ids on the current page, for "select all". */
  pageIds: readonly string[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSetMany: (ids: readonly string[], select: boolean) => void;
}

function SortHeader({
  label,
  column,
  sort,
  order,
  onToggleSort,
}: ProductsSortState & { label: string; column: ProductSort }) {
  const Icon = sort !== column ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-medium"
      onClick={() => onToggleSort(column)}
    >
      {label}
      <Icon className="size-3.5" aria-hidden />
    </button>
  );
}

/** `aria-sort` for the column the list is sorted by; nothing on the others. */
function sortMeta(column: ProductSort, { sort, order }: ProductsSortState): DataColumnMeta {
  return column === sort ? { sorted: order === "asc" ? "ascending" : "descending" } : {};
}

/**
 * The product table's columns. Rebuilt when sort or selection changes, since the headers and
 * checkboxes render from them.
 */
export function productsColumns(sorting: ProductsSortState, selection: ProductsSelectionState) {
  const { pageIds, selected, onToggle, onSetMany } = selection;
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length;
  const headerState =
    selectedOnPage === 0 ? false : selectedOnPage === pageIds.length ? true : "indeterminate";

  return helper.columns([
    helper.display({
      id: "select",
      header: () => (
        <Checkbox
          aria-label="Select all products on this page"
          disabled={pageIds.length === 0}
          checked={headerState}
          onCheckedChange={() => onSetMany(pageIds, headerState !== true)}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={`Select ${row.original.title}`}
          checked={selected.has(row.original._id)}
          onCheckedChange={() => onToggle(row.original._id)}
        />
      ),
    }),
    helper.display({
      id: "thumbnail",
      header: () => <span className="sr-only">Image</span>,
      cell: ({ row }) => <ProductThumbnail imageUrl={row.original.imageUrl} />,
    }),
    helper.display({
      id: "title",
      header: () => <SortHeader label="Product" column="title" {...sorting} />,
      cell: ({ row }) => <ProductCell product={row.original} />,
      meta: sortMeta("title", sorting),
    }),
    helper.display({
      id: "category",
      header: "Category",
      cell: ({ row }) => row.original.category.title,
    }),
    helper.display({
      id: "supplier",
      header: "Supplier",
      cell: ({ row }) =>
        row.original.supplier?.name ?? <span className="text-muted-foreground">Unassigned</span>,
    }),
    helper.display({
      id: "costPrice",
      header: "Cost",
      cell: ({ row }) => <Money amount={row.original.costPrice} />,
      meta: { align: "end" },
    }),
    helper.display({
      id: "salePrice",
      header: () => <SortHeader label="Sale" column="salePrice" {...sorting} />,
      cell: ({ row }) => <Money amount={row.original.salePrice} />,
      meta: { align: "end", ...sortMeta("salePrice", sorting) },
    }),
    helper.display({
      id: "quantity",
      header: () => <SortHeader label="Quantity" column="quantity" {...sorting} />,
      cell: ({ row }) => `${row.original.quantity} ${row.original.unit}`,
      meta: { align: "end", ...sortMeta("quantity", sorting) },
    }),
    helper.display({
      id: "stockStatus",
      header: "Stock",
      cell: ({ row }) => <StockBadge product={row.original} />,
    }),
    helper.display({
      id: "stepper",
      header: () => <span className="sr-only">Adjust by one</span>,
      cell: ({ row }) => <StockStepper product={row.original} />,
    }),
    helper.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <ProductRowActions product={row.original} />,
    }),
  ]);
}
