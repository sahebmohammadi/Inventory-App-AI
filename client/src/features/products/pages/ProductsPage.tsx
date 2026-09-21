import { useState } from "react";

import { ListBody, PageHeader } from "@/components/ListPage";
import { clearFiltersAction, ListEmpty } from "@/components/ListStates";
import { PageSizeSelect } from "@/components/PageSizeSelect";
import { Pagination } from "@/components/Pagination";
import { useCan } from "@/features/auth/hooks";

import { BulkAssignSupplier } from "../components/BulkAssignSupplier";
import { ProductFormDialog } from "../components/ProductFormDialog";
import { ProductsTable } from "../components/ProductsTable";
import { ProductsToolbar } from "../components/ProductsToolbar";
import { PAGE_SIZES, useProductListParams, useProducts, useRowSelection } from "../hooks";
import { useColumnVisibility } from "../lib/columnVisibility";

/** `/products` — the server-driven product table (sub-PRD 04 §3). */
export function ProductsPage() {
  const params = useProductListParams();
  const productsQuery = useProducts(params.query);
  const columns = useColumnVisibility();
  const selection = useRowSelection();
  const canEdit = useCan("products:edit");
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title="Products"
        description="Everything you stock, with what is on hand right now."
      />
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
      {canEdit && selection.selected.size > 0 && (
        <BulkAssignSupplier selectedIds={[...selection.selected]} onDone={selection.clear} />
      )}
      <ListBody
        query={productsQuery}
        what="products"
        isEmpty={(page) => page.items.length === 0}
        empty={
          <ListEmpty
            message={params.isFiltered ? "No products match these filters." : "No products yet."}
            action={clearFiltersAction(params.isFiltered, params.clearFilters)}
          />
        }
      >
        {(page) => (
          <>
            <ProductsTable
              products={page.items}
              sort={params.sort}
              order={params.order}
              onToggleSort={params.toggleSort}
              visibleColumns={columns.visible}
              selected={selection.selected}
              onToggleSelected={selection.toggle}
              onToggleAll={selection.setMany}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Pagination meta={page.meta} onPageChange={params.setPage} />
              <PageSizeSelect value={params.limit} options={PAGE_SIZES} onChange={params.setLimit} />
            </div>
          </>
        )}
      </ListBody>
      {adding && <ProductFormDialog onOpenChange={setAdding} />}
    </div>
  );
}
