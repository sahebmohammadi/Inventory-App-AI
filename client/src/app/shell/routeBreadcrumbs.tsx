import { useMatches } from "react-router";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import type { Crumb } from "@/components/Breadcrumbs";

type CrumbHandle = { crumb: string; crumbTo?: string };

/**
 * A route `handle` that adds one crumb to the trail. `to` overrides where the crumb links —
 * needed when the route's own path only redirects, as `/app` does to the dashboard.
 */
export function crumb(label: string, to?: string): CrumbHandle {
  return to === undefined ? { crumb: label } : { crumb: label, crumbTo: to };
}

function isCrumbHandle(handle: unknown): handle is CrumbHandle {
  return (
    typeof handle === "object" &&
    handle !== null &&
    "crumb" in handle &&
    typeof handle.crumb === "string"
  );
}

/** One crumb per matched route that declares one, outermost first. */
export function useRouteCrumbs(): Crumb[] {
  return useMatches().flatMap((match) =>
    isCrumbHandle(match.handle)
      ? [{ label: match.handle.crumb, to: match.handle.crumbTo ?? match.pathname }]
      : [],
  );
}

export function RouteBreadcrumbs({ className }: { className?: string }) {
  return <Breadcrumbs items={useRouteCrumbs()} className={className} />;
}
