import type { DashboardRangeParams, DashboardSeriesParams } from "../api";

/** Everything the dashboard shows; stock writes and a threshold change invalidate it all. */
export const dashboardQueryKey = ["dashboard"] as const;

export const dashboardSummaryQueryKey = (params: DashboardRangeParams | undefined) =>
  [...dashboardQueryKey, "summary", params] as const;

export const dashboardSeriesQueryKey = (params: DashboardSeriesParams | undefined) =>
  [...dashboardQueryKey, "series", params] as const;

export const dashboardAlertsQueryKey = (limit: number) => [...dashboardQueryKey, "alerts", limit] as const;
