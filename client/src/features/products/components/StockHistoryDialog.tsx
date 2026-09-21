import type { MovementType } from "@inventory/shared";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";

import { useProductMovements } from "../hooks";

const PAGE_SIZE = 10;
const TYPE_LABEL: Record<MovementType, string> = { RECEIVE: "Receive", SHIP: "Ship", ADJUSTMENT: "Adjustment" };
const TYPE_VARIANT = { RECEIVE: "outline", SHIP: "secondary", ADJUSTMENT: "default" } as const;

const whenFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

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
  const { data, isPending, isError, refetch } = useProductMovements(productId, {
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

        <label className="flex items-center gap-2 text-sm">
          Type
          <NativeSelect
            value={type}
            onChange={(event) => {
              setType(event.target.value as MovementType | "");
              setPage(1);
            }}
          >
            <option value="">All</option>
            {(Object.keys(TYPE_LABEL) as MovementType[]).map((option) => (
              <option key={option} value={option}>
                {TYPE_LABEL[option]}
              </option>
            ))}
          </NativeSelect>
        </label>

        {isError ? (
          <div role="alert" className="flex items-center gap-3 text-sm">
            Could not load the history.
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        ) : isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No movements yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <caption className="sr-only">Stock movements for {productTitle}</caption>
              <thead className="border-b bg-muted/40 text-left">
                <tr>
                  {["When", "Type", "Change", "Balance", "Note", "By"].map((label) => (
                    <th key={label} scope="col" className="px-3 py-2 font-medium">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.items.map((movement) => (
                  <tr key={movement._id}>
                    <td className="px-3 py-2 whitespace-nowrap">{whenFormat.format(new Date(movement.createdAt))}</td>
                    <td className="px-3 py-2">
                      <Badge variant={TYPE_VARIANT[movement.type]}>{TYPE_LABEL[movement.type]}</Badge>
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{movement.quantityAfter}</td>
                    <td className="px-3 py-2">{movement.reason ?? movement.note ?? ""}</td>
                    <td className="px-3 py-2">{movement.createdBy.displayName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span>
              Page {data.meta.page} of {data.meta.totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
