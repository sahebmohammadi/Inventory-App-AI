import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";

export interface FlowPoint {
  label: string;
  in: number;
  out: number;
}

export const FLOW_SERIES = [
  { key: "in", name: "In", color: "var(--flow-in)" },
  { key: "out", name: "Out", color: "var(--flow-out)" },
] as const;

function FlowTooltip({ active, payload, label, format }: TooltipContentProps & { format: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="mb-1 font-medium">{label}</p>
      {FLOW_SERIES.map((series) => {
        const entry = payload.find((item) => item.dataKey === series.key);
        return (
          <p key={series.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2 rounded-sm" style={{ background: series.color }} />
            <span className="text-muted-foreground">{series.name}</span>
            <span className="ml-auto tabular-nums">{format(Number(entry?.value ?? 0))}</span>
          </p>
        );
      })}
    </div>
  );
}

/** In and out side by side per bucket, on one axis. Decorative: the table beside it is the data. */
export function FlowBars({ data, format }: { data: FlowPoint[]; format: (n: number) => string }) {
  return (
    <div aria-hidden className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 256 }}>
        <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            minTickGap={16}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={72}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickFormatter={(value: number) => format(value)}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(props) => <FlowTooltip {...props} format={format} />}
          />
          {FLOW_SERIES.map((series) => (
            <Bar
              key={series.key}
              dataKey={series.key}
              name={series.name}
              fill={series.color}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
