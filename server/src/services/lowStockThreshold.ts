import { loadSettings } from "./settings.service.js";

/** `Settings.lowStockThreshold`, read live (sub-PRD 05 §1): low is `0 < quantity ≤ threshold`. */
export async function getLowStockThreshold(): Promise<number> {
  return (await loadSettings()).lowStockThreshold;
}
