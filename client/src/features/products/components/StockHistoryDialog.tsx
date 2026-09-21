import type { MovementType } from "@inventory/shared";
import { useState } from "react";

import { ListBody } from "@/components/ListPage";
import { ListEmpty } from "@/components/ListStates";
import { Pagination } from "@/components/Pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Dropdown } from "@/components/Dropdown";
import { LedgerTable } from "@/features/movements/components/LedgerTable";
import { MOVEMENT_TYPE_LABEL, MOVEMENT_TYPES } from "@/lib/movementType";

import { useProductMovements } from "../hooks";

const PAGE_SIZE = 10;

/**
 * A product's movements, newest first, with the acting user. It takes only an id and a title so
 * any page can mount it — including for an archived product, whose history stays readable.
 * Mount only while open.
 */
export function StockHistoryDialog({
  productId,
  productTitle,
  onOpenChange,
}: {
  productId: string;
  productTitle: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [type, setType] = useState<MovementType | "">("");
  const [page, setPage] = useState(1);
  const history = useProductMovements(productId, {
    page,
    limit: PAGE_SIZE,
    ...(type ? { type } : {}),
  });

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Stock history</DialogTitle>
          <DialogDescription>{productTitle}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="stock-history-type">Type</label>
          <Dropdown<MovementType | "">
            id="stock-history-type"
            value={type}
            options={[
              { value: "", label: "All" },
              ...MOVEMENT_TYPES.map((option) => ({ value: option, label: MOVEMENT_TYPE_LABEL[option] })),
            ]}
            onValueChange={(next) => {
              setType(next);
              setPage(1);
            }}
          />
        </div>

        <ListBody
          query={history}
          what="the history"
          isEmpty={(data) => data.items.length === 0}
          empty={
            <ListEmpty
              className="p-6"
              message={type ? "No movements of this type." : "No movements yet."}
            />
          }
        >
          {({ items, meta }) => (
            <>
              <LedgerTable
                movements={items}
                caption={`Stock movements for ${productTitle}`}
                variant="productHistory"
              />
              <Pagination meta={meta} onPageChange={setPage} />
            </>
          )}
        </ListBody>
      </DialogContent>
    </Dialog>
  );
}
