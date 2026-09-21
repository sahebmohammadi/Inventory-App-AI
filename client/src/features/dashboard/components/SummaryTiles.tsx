import type { DashboardSummary } from "@inventory/shared";

import { Money } from "@/components/Money";

interface Tile {
  label: string;
  value: React.ReactNode;
}

function TileGroup({ label, tiles }: { label: string; tiles: Tile[] }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border px-3 py-2">
            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Current-state KPIs (always as of now) and range KPIs (the picked range), all server-computed. */
export function SummaryTiles({ summary, rangeLabel }: { summary: DashboardSummary; rangeLabel: string }) {
  const { current, range } = summary;
  return (
    <div className="flex flex-col gap-4">
      <TileGroup
        label="Right now"
        tiles={[
          { label: "Active products", value: current.activeProducts.toLocaleString() },
          { label: "Stock value", value: <Money amount={current.stockValue} /> },
          { label: "Low stock", value: current.lowStockCount.toLocaleString() },
          { label: "Out of stock", value: current.outOfStockCount.toLocaleString() },
        ]}
      />
      <TileGroup
        label={rangeLabel}
        tiles={[
          { label: "Inbound value", value: <Money amount={range.inboundValue} /> },
          { label: "Income", value: <Money amount={range.income} /> },
          { label: "COGS", value: <Money amount={range.cogs} /> },
          { label: "Gross profit", value: <Money amount={range.grossProfit} /> },
        ]}
      />
    </div>
  );
}
