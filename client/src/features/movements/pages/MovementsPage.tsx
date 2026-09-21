import { ListBody, PageHeader } from "@/components/ListPage";
import { clearFiltersAction, ListEmpty } from "@/components/ListStates";
import { Pagination } from "@/components/Pagination";

import { LedgerSummary } from "../components/LedgerSummary";
import { LedgerTable } from "../components/LedgerTable";
import { MovementsToolbar } from "../components/MovementsToolbar";
import { useMovementListParams, useMovements } from "../hooks";

/** `/movements` — the read-only ledger with a summary of everything the filter matches (sub-PRD 04 §3). */
export function MovementsPage() {
  const params = useMovementListParams();
  const ledger = useMovements(params.query, { enabled: !params.rangeError });

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title="Stock Movements"
        description="Every receipt, shipment and adjustment, and who made it."
      />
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
      {/* A backwards range sends no request; the toolbar says why. */}
      {!params.rangeError && (
        <ListBody query={ledger} what="movements">
          {({ items, meta }) => (
            // The totals stay on screen when the page is empty: they describe the whole filter.
            <>
              <LedgerSummary totals={meta.totals} />
              {items.length === 0 ? (
                <ListEmpty
                  message={
                    params.isFiltered ? "No movements match these filters." : "No movements yet."
                  }
                  action={clearFiltersAction(params.isFiltered, params.clearFilters)}
                />
              ) : (
                <>
                  <LedgerTable movements={items} caption="Stock movements" />
                  <Pagination meta={meta} onPageChange={params.setPage} />
                </>
              )}
            </>
          )}
        </ListBody>
      )}
    </div>
  );
}
