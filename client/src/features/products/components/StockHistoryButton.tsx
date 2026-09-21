import type { ProductListItem } from "@inventory/shared";
import { History } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { StockHistoryDialog } from "./StockHistoryDialog";

/** "History" for a row, active or archived; anyone who can see the product can read its history. */
export function StockHistoryButton({ product }: { product: Pick<ProductListItem, "_id" | "title"> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Stock history of ${product.title}`}
        onClick={() => setOpen(true)}
      >
        <History />
        History
      </Button>
      {open && (
        <StockHistoryDialog productId={product._id} productTitle={product.title} onOpenChange={setOpen} />
      )}
    </>
  );
}
