import { ListBody, PageHeader } from "@/components/ListPage";
import { ListSkeleton } from "@/components/ListStates";
import { Skeleton } from "@/components/ui/skeleton";

import { RangePicker } from "../components/RangePicker";
import { RecentMovements } from "../components/RecentMovements";
import { StockAlerts } from "../components/StockAlerts";
import { StockFlowChart } from "../components/StockFlowChart";
import { SummaryTiles } from "../components/SummaryTiles";
import { useDashboardRange, useDashboardSeries, useDashboardSummary } from "../hooks";
import { PRESET_LABEL } from "../lib/range";

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** `/dashboard` — the reporting surface over the ledger (sub-PRD 05 §2). */
export function DashboardPage() {
  const range = useDashboardRange();
  const summary = useDashboardSummary(range.query);
  const series = useDashboardSeries(range.query && { ...range.query, tz: timeZone });
  const rangeLabel = range.preset === "custom" ? "In this range" : PRESET_LABEL[range.preset];

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Dashboard" description="Stock on hand now, and what moved in the range." />
        <RangePicker
          preset={range.preset}
          from={range.from}
          to={range.to}
          today={range.today}
          error={range.error}
          onPresetChange={range.setPreset}
          onFromChange={range.setFrom}
          onToChange={range.setTo}
        />
      </div>
      {/* A range that can't be shown sends nothing; the picker says why. */}
      {range.query && (
        <>
          <ListBody
            query={summary}
            what="dashboard figures"
            skeleton={
              <ListSkeleton
                label="Loading dashboard figures"
                className="grid grid-cols-2 gap-2 lg:grid-cols-4"
                itemClassName="h-16 rounded-xl"
              />
            }
          >
            {(data) => <SummaryTiles summary={data} rangeLabel={rangeLabel} />}
          </ListBody>
          <ListBody
            query={series}
            what="the stock chart"
            skeleton={<Skeleton aria-label="Loading the stock chart" className="h-80 w-full rounded-xl" />}
          >
            {(data) => <StockFlowChart series={data} />}
          </ListBody>
        </>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <StockAlerts />
        <RecentMovements />
      </div>
    </div>
  );
}
