import type { MovementTotals } from "@inventory/shared";

import { Money } from "@/components/Money";

/** Totals for everything the filter matches — computed by the server, not summed from the page. */
export function LedgerSummary({ totals }: { totals: MovementTotals }) {
  const tiles = [
    { label: "Units in", value: totals.unitsIn.toLocaleString() },
    { label: "Units out", value: totals.unitsOut.toLocaleString() },
    { label: "Inbound value", value: <Money amount={totals.inboundValue} /> },
    { label: "Income", value: <Money amount={totals.income} /> },
  ];
  return (
    <dl aria-label="Totals for the current filter" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-xl border px-3 py-2">
          <dt className="text-xs text-muted-foreground">{tile.label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
