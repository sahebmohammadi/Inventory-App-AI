import { ROUTES } from "@inventory/shared";
import type { DashboardAlert, DashboardInterval, DashboardSeries, DashboardSummary } from "@inventory/shared";

import { api } from "@/lib/api";

export interface DashboardRangeParams {
  /** ISO instants: the person's local day bounds. No `from` is all time. */
  from?: string;
  to: string;
}

export interface DashboardSeriesParams extends DashboardRangeParams {
  /** The person's IANA zone, so buckets are their calendar days. */
  tz: string;
  interval?: DashboardInterval;
}

export async function getSummary(params: DashboardRangeParams): Promise<DashboardSummary> {
  const res = await api.get<{ data: DashboardSummary }>(ROUTES.dashboard.summary, { params });
  return res.data.data;
}

export async function getSeries(params: DashboardSeriesParams): Promise<DashboardSeries> {
  const res = await api.get<{ data: DashboardSeries }>(ROUTES.dashboard.series, { params });
  return res.data.data;
}

export async function listAlerts(limit: number): Promise<DashboardAlert[]> {
  const res = await api.get<{ data: DashboardAlert[] }>(ROUTES.dashboard.alerts, { params: { limit } });
  return res.data.data;
}
