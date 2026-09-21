import type { UseQueryResult } from "@tanstack/react-query";

import { ListLoadError, ListSkeleton } from "./ListStates";

/** A page's title and the one line under it that says what the page is for. */
export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

interface ListBodyProps<TData> {
  query: UseQueryResult<TData>;
  /** Plural, lower case: "products". Names the loading and error states. */
  what: string;
  /** Overrides the default row skeleton, for a grid. */
  skeleton?: React.ReactNode;
  /** Leave out when the populated view renders its own empty state. */
  isEmpty?: (data: TData) => boolean;
  empty?: React.ReactNode;
  children: (data: TData) => React.ReactNode;
}

/**
 * The four states every list screen needs (client/CLAUDE.md): loading, error with retry, empty,
 * and populated. While a new page or filter loads, the previous page stays on screen, marked busy.
 */
export function ListBody<TData>({
  query,
  what,
  skeleton,
  isEmpty,
  empty,
  children,
}: ListBodyProps<TData>) {
  if (query.isPending) return skeleton ?? <ListSkeleton label={`Loading ${what}`} />;
  if (query.isError) return <ListLoadError what={what} onRetry={() => void query.refetch()} />;
  if (isEmpty?.(query.data)) return empty;
  return (
    <div className="flex flex-col gap-4" aria-busy={query.isPlaceholderData || undefined}>
      {children(query.data)}
    </div>
  );
}
