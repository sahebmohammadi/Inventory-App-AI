import type { ProductListItem } from "@inventory/shared";
import { History, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";
import { ConfirmDialog } from "@/features/profile/components/ConfirmDialog";
import { errorCodeOf } from "@/lib/api";

import { useRestoreProduct } from "../hooks";
import { StockHistoryDialog } from "./StockHistoryDialog";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function ArchivedRow({ product }: { product: ProductListItem }) {
  const canRestore = useCan("products:archive");
  const restore = useRestoreProduct();
  const [viewingHistory, setViewingHistory] = useState(false);

  function onRestore() {
    restore.mutate(product._id, {
      onSuccess: () => toast.success(`“${product.title}” restored.`),
      onError: (error) =>
        toast.error(
          errorCodeOf(error) === "NOT_FOUND"
            ? "This product no longer exists."
            : "Could not restore the product. Please try again.",
        ),
    });
  }

  return (
    <tr>
      <td className="px-3 py-2">
        <div className="font-medium">{product.title}</div>
        <div className="text-xs text-muted-foreground">{product.sku}</div>
      </td>
      <td className="px-3 py-2">{product.category.title}</td>
      <td className="px-3 py-2">{product.supplier?.name ?? "Unassigned"}</td>
      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
        {product.quantity} {product.unit}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        {product.archivedAt ? dateFormat.format(new Date(product.archivedAt)) : ""}
        {product.archivedBy && <div className="text-xs text-muted-foreground">by {product.archivedBy.displayName}</div>}
      </td>
      <td className="px-3 py-2">
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" aria-label={`Stock history of ${product.title}`} onClick={() => setViewingHistory(true)}>
            <History />
            History
          </Button>
          {canRestore && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" aria-label={`Restore ${product.title}`}>
                  <RotateCcw />
                  Restore
                </Button>
              }
              title={`Restore “${product.title}”?`}
              description="It returns to the product list and can take stock movements again."
              confirmLabel="Restore"
              onConfirm={onRestore}
            />
          )}
        </div>
        {viewingHistory && (
          <StockHistoryDialog productId={product._id} productTitle={product.title} onOpenChange={setViewingHistory} />
        )}
      </td>
    </tr>
  );
}

/** Archived products, read-only: history for anyone, Restore for whoever may archive. */
export function ArchivedTable({ products }: { products: ProductListItem[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <caption className="sr-only">Archived products</caption>
        <thead className="border-b bg-muted/40 text-left">
          <tr>
            {["Product", "Category", "Supplier", "On hand", "Archived", ""].map((label, index) => (
              <th key={index} scope="col" className="px-3 py-2 font-medium">
                {label || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {products.map((product) => (
            <ArchivedRow key={product._id} product={product} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
