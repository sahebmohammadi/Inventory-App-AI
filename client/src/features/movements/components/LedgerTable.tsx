import type { MovementEntity } from "@inventory/shared";
import { useTable } from "@tanstack/react-table";

import { DataTable, listTableFeatures } from "@/components/DataTable";

import { ledgerColumns, productHistoryColumns } from "./movementColumns";

interface LedgerTableProps {
  movements: MovementEntity[];
  caption: string;
  /** One product's history leaves out the product and the money columns. */
  variant?: "ledger" | "productHistory";
}

/** The read-only ledger: one row per Movement, newest first. */
export function LedgerTable({ movements, caption, variant = "ledger" }: LedgerTableProps) {
  const table = useTable({
    features: listTableFeatures,
    columns: variant === "ledger" ? ledgerColumns : productHistoryColumns,
    data: movements,
    getRowId: (movement) => movement._id,
  });

  return <DataTable table={table} caption={caption} />;
}
