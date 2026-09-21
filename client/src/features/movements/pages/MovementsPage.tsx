import { Pagination } from "@/components/Pagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { LedgerSummary } from "../components/LedgerSummary";
import { LedgerTable } from "../components/LedgerTable";
import { MovementsToolbar } from "../components/MovementsToolbar";
import { useMovementListParams, useMovements } from "../hooks";

/** `/movements` — the read-only ledger with a summary of everything the filter matches (sub-PRD 04 §3). */
export function MovementsPage() {
  const params = useMovementListParams();
  const ledger = useMovements(params.query, { enabled: !params.rangeError });

  let body: React.ReactNode;
  if (params.rangeError) {
    body = null;
  } else if (ledger.isPending) {
    body = (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading movements">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    );
  } else if (ledger.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border p-4">
        <p className="text-sm">Could not load movements.</p>
        <Button variant="outline" size="sm" onClick={() => void ledger.refetch()}>
          Try again
        </Button>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-4" aria-busy={ledger.isPlaceholderData || undefined}>
        <LedgerSummary totals={ledger.data.meta.totals} />
        {ledger.data.items.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-xl border p-6">
            <p className="text-sm">{params.isFiltered ? "No movements match these filters." : "No movements yet."}</p>
            {params.isFiltered && (
              <Button variant="outline" size="sm" onClick={params.clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <>
            <LedgerTable movements={ledger.data.items} />
            <Pagination meta={ledger.data.meta} onPageChange={params.setPage} />
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Stock Movements</h1>
        <p className="text-sm text-muted-foreground">Every receipt, shipment and adjustment, and who made it.</p>
      </div>
      <MovementsToolbar
        product={params.product}
        type={params.type}
        user={params.user}
        from={params.from}
        to={params.to}
        rangeError={params.rangeError}
        isFiltered={params.isFiltered}
        onProductChange={params.setProduct}
        onTypeChange={params.setType}
        onUserChange={params.setUser}
        onFromChange={params.setFrom}
        onToChange={params.setTo}
        onClear={params.clearFilters}
      />
      {body}
    </div>
  );
}
