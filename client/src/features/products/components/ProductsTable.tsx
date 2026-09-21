import type { ProductListItem, ProductSort } from "@inventory/shared";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";

import type { ColumnId } from "../lib/columnVisibility";
import { STOCK_LEVEL_LABEL, stockLevel } from "../lib/stockBadge";
import { ProductRowActions } from "./ProductRowActions";
import { StockStepper } from "./StockStepper";

/**
 * No sorting, filtering or pagination feature is registered: the server does all three, and a
 * table that could reorder the page in the browser would disagree with the `meta` under it.
 */
const productsTableFeatures = tableFeatures({});
const helper = createColumnHelper<typeof productsTableFeatures, ProductListItem>();

interface ProductsTableProps {
  products: ProductListItem[];
  sort: ProductSort;
  order: "asc" | "desc";
  visibleColumns: readonly ColumnId[];
  selected: ReadonlySet<string>;
  onToggleSort: (column: ProductSort) => void;
  onToggleSelected: (id: string) => void;
  onToggleAll: (ids: string[], select: boolean) => void;
}

function SortHeader({
  label,
  column,
  sort,
  order,
  onToggleSort,
}: {
  label: string;
  column: ProductSort;
  sort: ProductSort;
  order: "asc" | "desc";
  onToggleSort: (column: ProductSort) => void;
}) {
  const Icon = sort !== column ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return (
    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => onToggleSort(column)}>
      {label}
      <Icon className="size-3.5" aria-hidden />
    </button>
  );
}

const STOCK_BADGE_VARIANT = { out: "destructive", low: "secondary", in: "outline" } as const;

export function ProductsTable({
  products,
  sort,
  order,
  visibleColumns,
  selected,
  onToggleSort,
  onToggleSelected,
  onToggleAll,
}: ProductsTableProps) {
  const ids = products.map((product) => product._id);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const sortProps = { sort, order, onToggleSort };

  const columns = useMemo(
    () =>
      helper.columns([
        helper.display({
          id: "select",
          header: () => (
            <input
              type="checkbox"
              aria-label="Select all products on this page"
              checked={allSelected}
              onChange={(event) => onToggleAll(ids, event.target.checked)}
            />
          ),
          cell: ({ row }) => (
            <input
              type="checkbox"
              aria-label={`Select ${row.original.title}`}
              checked={selected.has(row.original._id)}
              onChange={() => onToggleSelected(row.original._id)}
            />
          ),
        }),
        helper.display({
          id: "thumbnail",
          header: () => <span className="sr-only">Image</span>,
          cell: ({ row }) =>
            row.original.imageUrl ? (
              <img src={row.original.imageUrl} alt="" className="size-10 rounded-md border object-cover" />
            ) : (
              <div className="size-10 rounded-md border bg-muted/40" aria-hidden />
            ),
        }),
        helper.accessor("title", {
          id: "title",
          header: () => <SortHeader label="Product" column="title" {...sortProps} />,
          cell: ({ row }) => (
            <div className="flex flex-col">
              <span className="font-medium">{row.original.title}</span>
              <span className="text-xs text-muted-foreground">{row.original.sku}</span>
            </div>
          ),
        }),
        helper.display({ id: "category", header: "Category", cell: ({ row }) => row.original.category.title }),
        helper.display({
          id: "supplier",
          header: "Supplier",
          cell: ({ row }) =>
            row.original.supplier?.name ?? <span className="text-muted-foreground">Unassigned</span>,
        }),
        helper.display({ id: "costPrice", header: "Cost", cell: ({ row }) => formatMoney(row.original.costPrice) }),
        helper.display({
          id: "salePrice",
          header: () => <SortHeader label="Sale" column="salePrice" {...sortProps} />,
          cell: ({ row }) => formatMoney(row.original.salePrice),
        }),
        helper.display({
          id: "quantity",
          header: () => <SortHeader label="Quantity" column="quantity" {...sortProps} />,
          cell: ({ row }) => {
            const level = stockLevel(row.original);
            return (
              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  {row.original.quantity} {row.original.unit}
                </span>
                <Badge variant={STOCK_BADGE_VARIANT[level]}>{STOCK_LEVEL_LABEL[level]}</Badge>
              </div>
            );
          },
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
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ids` is derived from `products`
    [sort, order, selected, allSelected, products, onToggleSort, onToggleSelected, onToggleAll],
  );

  const table = useTable({ features: productsTableFeatures, columns, data: products });
  const hidden = (id: string) => (id in HIDEABLE ? !visibleColumns.includes(id as ColumnId) : false);
  const sortedColumn = (id: string): ProductSort | null =>
    id === "title" || id === "salePrice" || id === "quantity" ? id : null;

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <caption className="sr-only">Products, with the actions available for each</caption>
        <thead className="border-b bg-muted/40 text-left">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers
                .filter((header) => !hidden(header.column.id))
                .map((header) => {
                  const sorted = sortedColumn(header.column.id);
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted && sorted === sort ? (order === "asc" ? "ascending" : "descending") : undefined
                      }
                      className="px-3 py-2 font-medium"
                    >
                      {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                    </th>
                  );
                })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="align-middle">
              {row
                .getAllCells()
                .filter((cell) => !hidden(cell.column.id))
                .map((cell) => (
                  <td key={cell.id} className="px-3 py-2">
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HIDEABLE: Record<ColumnId, true> = {
  thumbnail: true,
  category: true,
  supplier: true,
  costPrice: true,
  salePrice: true,
  quantity: true,
};
