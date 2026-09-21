/**
 * Stopgap until Settings lands (Task 5a): the seed value for `Settings.lowStockThreshold`.
 * Task 5a replaces this body with a read of the Settings document; callers stay as they are.
 */
const DEFAULT_LOW_STOCK_THRESHOLD = 10;

export async function getLowStockThreshold(): Promise<number> {
  return DEFAULT_LOW_STOCK_THRESHOLD;
}
