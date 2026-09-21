import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";

import * as dashboardApi from "../api";
import type { DashboardRangeParams, DashboardSeriesParams } from "../api";
import { dashboardAlertsQueryKey, dashboardSeriesQueryKey, dashboardSummaryQueryKey } from "./queryKeys";

export const ALERT_ROWS = 10;

/** `undefined` params (a custom range that can't be shown) send no request. */
export function useDashboardSummary(params: DashboardRangeParams | undefined) {
  return useQuery({
    queryKey: dashboardSummaryQueryKey(params),
    queryFn: params ? () => dashboardApi.getSummary(params) : skipToken,
    placeholderData: keepPreviousData,
  });
}

export function useDashboardSeries(params: DashboardSeriesParams | undefined) {
  return useQuery({
    queryKey: dashboardSeriesQueryKey(params),
    queryFn: params ? () => dashboardApi.getSeries(params) : skipToken,
    placeholderData: keepPreviousData,
  });
}

export function useDashboardAlerts() {
  return useQuery({
    queryKey: dashboardAlertsQueryKey(ALERT_ROWS),
    queryFn: () => dashboardApi.listAlerts(ALERT_ROWS),
  });
}
