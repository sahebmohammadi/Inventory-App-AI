import type { MovementEntity } from "@inventory/shared";

import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";

import { TYPE_LABEL, TYPE_VARIANT } from "../lib/movementType";

const whenFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const HEADERS = ["When", "Product", "Type", "Change", "Balance", "Unit cost", "Unit price", "Value", "Reason / note", "By"];

/** The read-only ledger: one row per Movement, newest first. */
export function LedgerTable({ movements }: { movements: MovementEntity[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <caption className="sr-only">Stock movements</caption>
        <thead className="border-b bg-muted/40 text-left">
          <tr>
            {HEADERS.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {movements.map((movement) => (
            <tr key={movement._id}>
              <td className="px-3 py-2 whitespace-nowrap">{whenFormat.format(new Date(movement.createdAt))}</td>
              <td className="px-3 py-2">
                <div className="font-medium">{movement.productRef.title}</div>
                <div className="text-xs text-muted-foreground">{movement.productRef.sku}</div>
              </td>
              <td className="px-3 py-2">
                <Badge variant={TYPE_VARIANT[movement.type]}>{TYPE_LABEL[movement.type]}</Badge>
              </td>
              <td className="px-3 py-2 tabular-nums">{movement.delta > 0 ? `+${movement.delta}` : movement.delta}</td>
              <td className="px-3 py-2 tabular-nums">{movement.quantityAfter}</td>
              <td className="px-3 py-2 tabular-nums">{formatMoney(movement.unitCost)}</td>
              <td className="px-3 py-2 tabular-nums">{formatMoney(movement.unitPrice)}</td>
              <td className="px-3 py-2 tabular-nums">{formatMoney(movement.value)}</td>
              <td className="px-3 py-2">{movement.reason ?? movement.note ?? ""}</td>
              <td className="px-3 py-2 whitespace-nowrap">{movement.createdBy.displayName}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
