import { useState } from "react";
import type { DashboardInterval, DashboardSeries } from "@inventory/shared";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSettings } from "@/features/settings/hooks";
import { formatMoney } from "@/lib/money";

import { formatBucket } from "../lib/range";
import { FLOW_SERIES, FlowBars, type FlowPoint } from "./FlowBars";

type Measure = "units" | "value";

const BUCKET_HEADING: Record<DashboardInterval, string> = { day: "Day", week: "Week of", month: "Month" };

const MEASURE_FIELDS = {
  units: { in: "unitsIn", out: "unitsOut" },
  value: { in: "valueIn", out: "valueOut" },
} as const;

function Legend() {
  return (
    <ul className="flex gap-4 text-xs text-muted-foreground">
      {FLOW_SERIES.map((series) => (
        <li key={series.key} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: series.color }} />
          {series.name}
        </li>
      ))}
    </ul>
  );
}

/** Stock in vs out per day, week or month (PRD §7.8), in units or at cost. */
export function StockFlowChart({ series }: { series: DashboardSeries }) {
  const [measure, setMeasure] = useState<Measure>("units");
  const { data: settings } = useSettings();

  function pointsFor(which: Measure): FlowPoint[] {
    const fields = MEASURE_FIELDS[which];
    return series.buckets.map((bucket) => ({
      label: formatBucket(bucket.date, series.interval),
      in: bucket[fields.in],
      out: bucket[fields.out],
    }));
  }

  function formatterFor(which: Measure) {
    return (n: number) =>
      which === "value" && settings ? formatMoney(n, settings.currency) : n.toLocaleString();
  }

  return (
    <section aria-labelledby="stock-flow-heading" className="flex flex-col gap-3 rounded-xl border p-4">
      <Tabs value={measure} onValueChange={(next) => setMeasure(next as Measure)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h2 id="stock-flow-heading" className="text-sm font-medium">
              Stock in vs out
            </h2>
            <Legend />
          </div>
          <TabsList aria-label="Measure">
            <TabsTrigger value="units">Units</TabsTrigger>
            <TabsTrigger value="value">Value</TabsTrigger>
          </TabsList>
        </div>
        {(["units", "value"] as const).map((which) => {
          const points = pointsFor(which);
          const format = formatterFor(which);
          return (
            <TabsContent key={which} value={which}>
              <FlowBars data={points} format={format} />
              <div className="sr-only">
                <Table caption={`Stock in vs out by ${series.interval}`}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{BUCKET_HEADING[series.interval]}</TableHead>
                      <TableHead>In</TableHead>
                      <TableHead>Out</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {points.map((point, index) => (
                      <TableRow key={series.buckets[index]?.date ?? index}>
                        <TableCell>{point.label}</TableCell>
                        <TableCell align="end">{format(point.in)}</TableCell>
                        <TableCell align="end">{format(point.out)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          );
        })}
      </Tabs>
    </section>
  );
}
