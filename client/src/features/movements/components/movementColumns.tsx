import type { MovementEntity } from "@inventory/shared";
import { createColumnHelper } from "@tanstack/react-table";

import type { ListTableFeatures } from "@/components/DataTable";
import { Money } from "@/components/Money";
import { MovementTypeBadge } from "@/components/MovementTypeBadge";
import { formatDateTime } from "@/lib/dates";
import { signedDelta } from "@/lib/movementType";

const helper = createColumnHelper<ListTableFeatures, MovementEntity>();

const when = helper.accessor("createdAt", {
  id: "when",
  header: "When",
  cell: ({ getValue }) => formatDateTime(getValue()),
  meta: { className: "whitespace-nowrap" },
});

const product = helper.display({
  id: "product",
  header: "Product",
  cell: ({ row }) => (
    <>
      <div className="font-medium">{row.original.productRef.title}</div>
      <div className="text-xs text-muted-foreground">{row.original.productRef.sku}</div>
    </>
  ),
});

const type = helper.accessor("type", {
  header: "Type",
  cell: ({ getValue }) => <MovementTypeBadge type={getValue()} />,
});

const delta = helper.accessor("delta", {
  header: "Change",
  cell: ({ getValue }) => signedDelta(getValue()),
  meta: { align: "end" },
});

const balance = helper.accessor("quantityAfter", {
  header: "Balance",
  meta: { align: "end" },
});

const unitCost = helper.accessor("unitCost", {
  header: "Unit cost",
  cell: ({ getValue }) => <Money amount={getValue()} />,
  meta: { align: "end" },
});

const unitPrice = helper.accessor("unitPrice", {
  header: "Unit price",
  cell: ({ getValue }) => <Money amount={getValue()} />,
  meta: { align: "end" },
});

const value = helper.accessor("value", {
  header: "Value",
  cell: ({ getValue }) => <Money amount={getValue()} />,
  meta: { align: "end" },
});

const note = helper.display({
  id: "note",
  header: "Reason / note",
  cell: ({ row }) => row.original.reason ?? row.original.note ?? "",
});

const by = helper.display({
  id: "by",
  header: "By",
  cell: ({ row }) => row.original.createdBy.displayName,
  meta: { className: "whitespace-nowrap" },
});

/** The full ledger, across every product. */
export const ledgerColumns = helper.columns([
  when,
  product,
  type,
  delta,
  balance,
  unitCost,
  unitPrice,
  value,
  note,
  by,
]);

/** One product's history: the product and the money columns are left out. */
export const productHistoryColumns = helper.columns([when, type, delta, balance, note, by]);
