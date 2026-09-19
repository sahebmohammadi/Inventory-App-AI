import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const CATALOG_GRID_CLASS = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

export function CatalogGridSkeleton({ label }: { label: string }) {
  return (
    <div className={CATALOG_GRID_CLASS} aria-label={label} aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-32 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function CatalogLoadError({ entityPlural, onRetry }: { entityPlural: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border p-6">
      <p className="text-sm text-muted-foreground">Could not load {entityPlural}.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

interface CatalogEmptyProps {
  /** Set when a search found nothing, rather than there being nothing at all. */
  search: string;
  entityPlural: string;
  addLabel: string;
  onAdd?: () => void;
}

export function CatalogEmpty({ search, entityPlural, addLabel, onAdd }: CatalogEmptyProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-10 text-center">
      <p className="text-sm text-muted-foreground">
        {search ? `No ${entityPlural} match “${search}”.` : `No ${entityPlural} yet.`}
      </p>
      {!search && onAdd && <Button onClick={onAdd}>{addLabel}</Button>}
    </div>
  );
}
