import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shown on a cold load while the route guards find out who is signed in. Deliberately neutral —
 * no nav and no account data — so a Guest never glimpses the shell.
 */
export function FullPageSkeleton() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-4">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-4 w-56" />
    </div>
  );
}
