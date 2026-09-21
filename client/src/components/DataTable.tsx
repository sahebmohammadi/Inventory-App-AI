import { tableFeatures, type ReactTable, type RowData } from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableAlign,
} from "@/components/ui/table";

/** How a column lays itself out, set on a column definition's `meta`. */
export interface DataColumnMeta {
  align?: TableAlign;
  className?: string;
  /** The column the list is sorted by, for `aria-sort` on its header. */
  sorted?: "ascending" | "descending";
}

/**
 * The feature set every list table registers. No sorting, filtering or pagination feature: the
 * server does all three, and a table that could reorder the page in the browser would disagree
 * with the `meta` under it (client/CLAUDE.md).
 */
export const listTableFeatures = tableFeatures({ columnMeta: {} as DataColumnMeta });
export type ListTableFeatures = typeof listTableFeatures;

interface DataTableProps<TData extends RowData> {
  table: ReactTable<ListTableFeatures, TData>;
  /** Read by screen readers only. */
  caption: string;
  /** Leave out to show every column. */
  isColumnVisible?: (columnId: string) => boolean;
  rowClassName?: string;
}

/** Renders a TanStack table with the `ui/table` primitives, laid out by each column's `meta`. */
export function DataTable<TData extends RowData>({
  table,
  caption,
  isColumnVisible = () => true,
  rowClassName,
}: DataTableProps<TData>) {
  return (
    <Table caption={caption}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers
              .filter((header) => isColumnVisible(header.column.id))
              .map((header) => {
                const meta = header.column.columnDef.meta;
                return (
                  <TableHead key={header.id} align={meta?.align} aria-sort={meta?.sorted}>
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                );
              })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className={rowClassName}>
            {row
              .getAllCells()
              .filter((cell) => isColumnVisible(cell.column.id))
              .map((cell) => {
                const meta = cell.column.columnDef.meta;
                return (
                  <TableCell key={cell.id} align={meta?.align} className={meta?.className}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                );
              })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
