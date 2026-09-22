import type { ProductListItem } from "@inventory/shared";
import { createColumnHelper, useTable } from "@tanstack/react-table";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable, listTableFeatures, type ListTableFeatures } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";
import { formatDate } from "@/lib/dates";

import { useRestoreProduct } from "../hooks";
import { productErrorMessage } from "../lib/productErrors";
import { ProductCell } from "./productCells";
import { StockHistoryButton } from "./StockHistoryButton";

function ArchivedRowActions({ product }: { product: ProductListItem }) {
  const canRestore = useCan("products:archive");
  const restore = useRestoreProduct();

  function onRestore() {
    restore.mutate(product._id, {
      onSuccess: () => toast.success(`“${product.title}” restored.`),
      onError: (error) =>
        toast.error(productErrorMessage(error, "Could not restore the product. Please try again.")),
    });
  }

  return (
    <div className="flex justify-end gap-1">
      <StockHistoryButton product={product} />
      {canRestore && (
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Restore ${product.title}`}
              loading={restore.isPending}
            >
              <RotateCcw />
              Restore
            </Button>
          }
          title={`Restore “${product.title}”?`}
          description="It returns to the product list and can take stock movements again."
          confirmLabel="Restore"
          destructive={false}
          onConfirm={onRestore}
        />
      )}
    </div>
  );
}

const helper = createColumnHelper<ListTableFeatures, ProductListItem>();

const archivedColumns = helper.columns([
  helper.display({
    id: "product",
    header: "Product",
    cell: ({ row }) => <ProductCell product={row.original} />,
  }),
  helper.display({
    id: "category",
    header: "Category",
    cell: ({ row }) => row.original.category.title,
  }),
  helper.display({
    id: "supplier",
    header: "Supplier",
    cell: ({ row }) => row.original.supplier?.name ?? "Unassigned",
  }),
  helper.display({
    id: "onHand",
    header: "On hand",
    cell: ({ row }) => `${row.original.quantity} ${row.original.unit}`,
    meta: { align: "end" },
  }),
  helper.display({
    id: "archived",
    header: "Archived",
    cell: ({ row }) => (
      <>
        {row.original.archivedAt ? formatDate(row.original.archivedAt) : ""}
        {row.original.archivedBy && (
          <div className="text-xs text-muted-foreground">
            by {row.original.archivedBy.displayName}
          </div>
        )}
      </>
    ),
    meta: { className: "whitespace-nowrap" },
  }),
  helper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <ArchivedRowActions product={row.original} />,
  }),
]);

/** Archived products, read-only: history for anyone, Restore for whoever may archive. */
export function ArchivedTable({ products }: { products: ProductListItem[] }) {
  const table = useTable({
    features: listTableFeatures,
    columns: archivedColumns,
    data: products,
    getRowId: (product) => product._id,
  });

  return <DataTable table={table} caption="Archived products" />;
}
