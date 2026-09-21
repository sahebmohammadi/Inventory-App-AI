import type { ProductListItem } from "@inventory/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";

import { stepStock } from "../lib/stepBatcher";

/**
 * `+` receives 1 and `−` ships 1. Rapid clicks are netted per row into one movement (five `+`
 * is one RECEIVE of 5; `+ −` sends nothing) by `stepStock`, which also moves the quantity
 * column immediately. `−` disables at zero.
 */
export function StockStepper({ product }: { product: ProductListItem }) {
  const canRecord = useCan("movements:record");
  const queryClient = useQueryClient();
  if (!canRecord) return null;

  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Ship 1 ${product.title}`}
        disabled={product.quantity <= 0}
        onClick={() => stepStock(queryClient, product, -1)}
      >
        <Minus />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Receive 1 ${product.title}`}
        onClick={() => stepStock(queryClient, product, 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
