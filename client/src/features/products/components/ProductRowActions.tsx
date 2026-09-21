import type { ProductListItem } from "@inventory/shared";
import { Archive, History, Pencil, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";
import { ConfirmDialog } from "@/features/profile/components/ConfirmDialog";
import { errorCodeOf } from "@/lib/api";

import { useArchiveProduct } from "../hooks";
import { AdjustStockDialog } from "./AdjustStockDialog";
import { ProductFormDialog } from "./ProductFormDialog";
import { StockHistoryDialog } from "./StockHistoryDialog";

/** Edit for anyone who may edit; Archive only where the permission map allows it. */
export function ProductRowActions({ product }: { product: ProductListItem }) {
  const canEdit = useCan("products:edit");
  const canArchive = useCan("products:archive");
  const canRecord = useCan("movements:record");
  const archive = useArchiveProduct();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [viewingHistory, setViewingHistory] = useState(false);

  function onArchive() {
    archive.mutate(product._id, {
      onSuccess: () => toast.success(`“${product.title}” archived.`),
      onError: (error) =>
        toast.error(
          errorCodeOf(error) === "NOT_FOUND"
            ? "This product no longer exists."
            : "Could not archive the product. Please try again.",
        ),
    });
  }

  return (
    <div className="flex justify-end gap-1">
      {canEdit && (
        <Button variant="ghost" size="sm" aria-label={`Edit ${product.title}`} onClick={() => setEditing(true)}>
          <Pencil />
          Edit
        </Button>
      )}
      {canRecord && (
        <Button variant="ghost" size="sm" aria-label={`Adjust stock of ${product.title}`} onClick={() => setAdjusting(true)}>
          <SlidersHorizontal />
          Adjust stock
        </Button>
      )}
      <Button variant="ghost" size="sm" aria-label={`Stock history of ${product.title}`} onClick={() => setViewingHistory(true)}>
        <History />
        History
      </Button>
      {canArchive && (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm" aria-label={`Archive ${product.title}`}>
              <Archive />
              Archive
            </Button>
          }
          title={`Archive “${product.title}”?`}
          description="It disappears from this list and can't take new stock movements. Its history is kept."
          confirmLabel="Archive"
          onConfirm={onArchive}
        />
      )}
      {editing && <ProductFormDialog product={product} onOpenChange={setEditing} />}
      {adjusting && <AdjustStockDialog product={product} onOpenChange={setAdjusting} />}
      {viewingHistory && (
        <StockHistoryDialog productId={product._id} productTitle={product.title} onOpenChange={setViewingHistory} />
      )}
    </div>
  );
}
