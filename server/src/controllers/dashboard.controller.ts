import type { NextFunction, Request, Response } from "express";
import type { DashboardAlertsQuery, DashboardRangeQuery, DashboardSeriesQuery } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { getDashboardSeries, getDashboardSummary, listDashboardAlerts } from "../services/dashboard.service.js";

export async function summary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await getDashboardSummary(req.query as unknown as DashboardRangeQuery));
  } catch (err) {
    next(err);
  }
}

export async function series(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await getDashboardSeries(req.query as unknown as DashboardSeriesQuery));
  } catch (err) {
    next(err);
  }
}

export async function alerts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await listDashboardAlerts(req.query as unknown as DashboardAlertsQuery));
  } catch (err) {
    next(err);
  }
}
