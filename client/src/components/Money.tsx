import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/features/settings/hooks";
import { formatMoney } from "@/lib/money";

/**
 * An amount in the Settings currency. Settings are prefetched with the app shell; until they
 * arrive this is a skeleton rather than a guessed currency, and a dash if they can't be loaded.
 */
export function Money({ amount }: { amount: number }) {
  const { data: settings, isError } = useSettings();
  if (!settings && isError) return <span title="Settings could not be loaded">—</span>;
  if (!settings) return <Skeleton className="inline-block h-4 w-14 align-middle" aria-label="Loading amount" />;
  return <>{formatMoney(amount, settings.currency)}</>;
}
