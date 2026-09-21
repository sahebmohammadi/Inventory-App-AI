import { Link } from "react-router";

import { ListLoadError, ListSkeleton } from "@/components/ListStates";
import { MovementTypeBadge } from "@/components/MovementTypeBadge";
import { useMovements } from "@/features/movements/hooks";
import { APP_PATHS } from "@/lib/appPaths";
import { formatDateTime } from "@/lib/dates";

const FEED = { page: 1, limit: 10 };

/** The newest movements, whatever the range, each with the person who made it (PRD §5). */
export function RecentMovements() {
  const movements = useMovements(FEED);

  return (
    <section aria-labelledby="recent-movements-heading" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 id="recent-movements-heading" className="text-sm font-medium">
        Recent movements
      </h2>
      {movements.isPending ? (
        <ListSkeleton label="Loading recent movements" itemClassName="h-10 w-full rounded-lg" />
      ) : movements.isError ? (
        <ListLoadError what="recent movements" onRetry={() => void movements.refetch()} />
      ) : movements.data.items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No movements yet.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {movements.data.items.map((movement) => (
            <li key={movement._id} className="flex items-center gap-3 py-2 text-sm">
              <MovementTypeBadge type={movement.type} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{movement.productRef.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {movement.createdBy.displayName} · {formatDateTime(movement.createdAt)}
                </span>
              </div>
              <span className="tabular-nums font-medium">
                {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to={APP_PATHS.movements} className="text-sm text-primary hover:underline">
        View all movements
      </Link>
    </section>
  );
}
