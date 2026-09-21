import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface ListSkeletonProps {
  /** Read out while loading: "Loading products". */
  label: string;
  /** The container's layout; a stack of rows by default. */
  className?: string;
  /** One placeholder's shape; a table row's height by default. */
  itemClassName?: string;
}

/** The loading state of a list: placeholders shaped like what's coming, not a spinner. */
export function ListSkeleton({
  label,
  className = "flex flex-col gap-2",
  itemClassName = "h-12 w-full rounded-lg",
}: ListSkeletonProps) {
  return (
    <div className={className} aria-label={label} aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className={itemClassName} />
      ))}
    </div>
  );
}

/** The error state of a list. `what` is plural, lower case: "products". */
export function ListLoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border p-6">
      <p className="text-sm text-muted-foreground">Could not load {what}.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

interface ListEmptyProps {
  message: string;
  /** The primary action: "Add category", or "Clear filters" when a filter found nothing. */
  action?: { label: React.ReactNode; onClick: () => void; primary?: boolean };
  className?: string;
}

/** The empty state of a list, with the one action that gets it out of being empty. */
export function ListEmpty({ message, action, className }: ListEmptyProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border border-dashed p-10 text-center",
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">{message}</p>
      {action && (
        <Button variant={action.primary ? "default" : "outline"} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** The action for an empty list that only a filter made empty. */
export function clearFiltersAction(isFiltered: boolean, onClear: () => void) {
  return isFiltered ? { label: "Clear filters", onClick: onClear } : undefined;
}
