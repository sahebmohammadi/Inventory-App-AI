import { useCallback, useState } from "react";

import { Pagination } from "@/components/Pagination";
import { NativeSelect } from "@/components/ui/native-select";
import { useCan } from "@/features/auth/hooks";

import { BulkAssignSupplier } from "../components/BulkAssignSupplier";
import { ProductFormDialog } from "../components/ProductFormDialog";
import { ProductsEmpty, ProductsLoadError, ProductsSkeleton } from "../components/ProductsListStates";
import { ProductsTable } from "../components/ProductsTable";
import { ProductsToolbar } from "../components/ProductsToolbar";
import { PAGE_SIZES, useProductListParams, useProducts } from "../hooks";
import { useColumnVisibility } from "../lib/columnVisibility";

/** `/products` — the server-driven product table (sub-PRD 04 §3). */
export function ProductsPage() {
  const params = useProductListParams();
  const productsQuery = useProducts(params.query);
  const columns = useColumnVisibility();
  const canEdit = useCan("products:edit");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const toggleSelected = useCallback((id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const toggleAll = useCallback((ids: string[], select: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (select) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);
  const clearSelection = useCallback(() => setSelected(new Set()), []);

  let body: React.ReactNode;
  if (productsQuery.isPending) {
    body = <ProductsSkeleton />;
  } else if (productsQuery.isError) {
    body = <ProductsLoadError onRetry={() => void productsQuery.refetch()} />;
  } else if (productsQuery.data.items.length === 0) {
    body = <ProductsEmpty isFiltered={params.isFiltered} onClearFilters={params.clearFilters} />;
  } else {
    body = (
      <div className="flex flex-col gap-4" aria-busy={productsQuery.isPlaceholderData || undefined}>
        <ProductsTable
          products={productsQuery.data.items}
          sort={params.sort}
          order={params.order}
          visibleColumns={columns.visible}
          selected={selected}
          onToggleSort={params.toggleSort}
          onToggleSelected={toggleSelected}
          onToggleAll={toggleAll}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Pagination meta={productsQuery.data.meta} onPageChange={params.setPage} />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Rows per page
            <NativeSelect
              value={params.limit}
              onChange={(event) => params.setLimit(Number(event.target.value))}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </NativeSelect>
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Products</h1>
        <p className="text-sm text-muted-foreground">Everything you stock, with what is on hand right now.</p>
      </div>
      <ProductsToolbar
        search={params.search}
        category={params.category}
        supplier={params.supplier}
        stockStatus={params.stockStatus}
        visibleColumns={columns.visible}
        onSearchChange={params.setSearch}
        onCategoryChange={params.setCategory}
        onSupplierChange={params.setSupplier}
        onStockStatusChange={params.setStockStatus}
        onToggleColumn={columns.toggle}
        onAdd={() => setAdding(true)}
      />
      {canEdit && selected.size > 0 && (
        <BulkAssignSupplier selectedIds={[...selected]} onDone={clearSelection} />
      )}
      {body}
      {adding && <ProductFormDialog onOpenChange={setAdding} />}
    </div>
  );
}
