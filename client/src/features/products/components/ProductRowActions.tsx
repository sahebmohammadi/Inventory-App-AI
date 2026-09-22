import type { ProductListItem } from "@inventory/shared";
import { Archive, Pencil, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";

import { useArchiveProduct } from "../hooks";
import { productErrorMessage } from "../lib/productErrors";
import { AdjustStockDialog } from "./AdjustStockDialog";
import { ProductFormDialog } from "./ProductFormDialog";
import { StockHistoryButton } from "./StockHistoryButton";

/** Edit for anyone who may edit; Archive only where the permission map allows it. */
export function ProductRowActions({ product }: { product: ProductListItem }) {
  const canEdit = useCan("products:edit");
  const canArchive = useCan("products:archive");
  const canRecord = useCan("movements:record");
  const archive = useArchiveProduct();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);

  function onArchive() {
    archive.mutate(product._id, {
      onSuccess: () => toast.success(`“${product.title}” archived.`),
      onError: (error) =>
        toast.error(productErrorMessage(error, "Could not archive the product. Please try again.")),
    });
  }

  return (
    <div className="flex justify-end gap-1">
      {canEdit && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Edit ${product.title}`}
          onClick={() => setEditing(true)}
        >
          <Pencil />
          Edit
        </Button>
      )}
      {canRecord && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Adjust stock of ${product.title}`}
          onClick={() => setAdjusting(true)}
        >
          <SlidersHorizontal />
          Adjust stock
        </Button>
      )}
      <StockHistoryButton product={product} />
      {canArchive && (
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Archive ${product.title}`}
              loading={archive.isPending}
            >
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
    </div>
  );
}
