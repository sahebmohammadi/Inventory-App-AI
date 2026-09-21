import type { NextFunction, Request, Response } from "express";
import type { SettingsPatchInput } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { signedInAccount } from "../middleware/requireAuth.js";
import { getSettings, updateSettings } from "../services/settings.service.js";

export async function get(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await getSettings());
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendData(res, await updateSettings(req.body as SettingsPatchInput, signedInAccount(req)._id));
  } catch (err) {
    next(err);
  }
}
