import { ListBody, PageHeader } from "@/components/ListPage";
import { clearFiltersAction, ListEmpty } from "@/components/ListStates";
import { PageSizeSelect } from "@/components/PageSizeSelect";
import { Pagination } from "@/components/Pagination";
import { SearchInput } from "@/components/SearchInput";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

import { ArchivedTable } from "../components/ArchivedTable";
import { ProductFilterSelects } from "../components/ProductFilterSelects";
import { PAGE_SIZES, useProductListParams, useProducts } from "../hooks";

/** `/archived` — archived products with search and category / supplier filters (sub-PRD 04 §3). */
export function ArchivedPage() {
  const params = useProductListParams();
  const productsQuery = useProducts({ ...params.query, archived: "true" });
  const [draft, setDraft] = useDebouncedSearch(params.search, params.setSearch);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title="Archived"
        description="Products taken out of everyday use. Their history is kept; they take no new movements until restored."
      />
      <div className="flex flex-col gap-2">
        <SearchInput
          aria-label="Search archived products"
          placeholder="Search title or SKU"
          value={draft}
          onValueChange={setDraft}
        />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <ProductFilterSelects
            category={params.category}
            supplier={params.supplier}
            onCategoryChange={params.setCategory}
            onSupplierChange={params.setSupplier}
          />
        </div>
      </div>
      <ListBody
        query={productsQuery}
        what="archived products"
        isEmpty={(page) => page.items.length === 0}
        empty={
          <ListEmpty
            message={
              params.isFiltered ? "No archived products match these filters." : "No archived products."
            }
            action={clearFiltersAction(params.isFiltered, params.clearFilters)}
          />
        }
      >
        {(page) => (
          <>
            <ArchivedTable products={page.items} />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Pagination meta={page.meta} onPageChange={params.setPage} />
              <PageSizeSelect value={params.limit} options={PAGE_SIZES} onChange={params.setLimit} />
            </div>
          </>
        )}
      </ListBody>
    </div>
  );
}
