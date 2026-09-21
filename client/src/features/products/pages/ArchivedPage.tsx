import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Pagination } from "@/components/Pagination";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useCategories, useSuppliers } from "@/features/catalog/hooks";

import { ArchivedTable } from "../components/ArchivedTable";
import { ProductsEmpty, ProductsLoadError, ProductsSkeleton } from "../components/ProductsListStates";
import { PAGE_SIZES, useProductListParams, useProducts } from "../hooks";

const SEARCH_DEBOUNCE_MS = 300;
const OPTIONS_LIMIT = 100;

/** `/archived` — archived products with search and category / supplier filters (sub-PRD 04 §3). */
export function ArchivedPage() {
  const params = useProductListParams();
  const productsQuery = useProducts({ ...params.query, archived: "true" });
  const categories = useCategories({ limit: OPTIONS_LIMIT, sort: "title", order: "asc" });
  const suppliers = useSuppliers({ limit: OPTIONS_LIMIT, sort: "name", order: "asc" });
  const [draft, setDraft] = useState(params.search);
  const { search, setSearch } = params;

  useEffect(() => {
    if (draft.trim() === search) return;
    const timer = setTimeout(() => setSearch(draft), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, search, setSearch]);

  let body: React.ReactNode;
  if (productsQuery.isPending) {
    body = <ProductsSkeleton />;
  } else if (productsQuery.isError) {
    body = <ProductsLoadError onRetry={() => void productsQuery.refetch()} />;
  } else if (productsQuery.data.items.length === 0) {
    body = params.isFiltered ? (
      <ProductsEmpty isFiltered onClearFilters={params.clearFilters} />
    ) : (
      <div className="rounded-xl border p-6 text-sm">No archived products.</div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-4" aria-busy={productsQuery.isPlaceholderData || undefined}>
        <ArchivedTable products={productsQuery.data.items} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Pagination meta={productsQuery.data.meta} onPageChange={params.setPage} />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Rows per page
            <NativeSelect value={params.limit} onChange={(event) => params.setLimit(Number(event.target.value))}>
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
        <h1 className="text-xl font-semibold">Archived</h1>
        <p className="text-sm text-muted-foreground">
          Products taken out of everyday use. Their history is kept; they take no new movements until restored.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search archived products"
            placeholder="Search title or SKU"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={100}
            className="pl-8"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <NativeSelect aria-label="Category" value={params.category} onChange={(e) => params.setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.data?.items.map((item) => (
              <option key={item._id} value={item._id}>
                {item.title}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="Supplier" value={params.supplier} onChange={(e) => params.setSupplier(e.target.value)}>
            <option value="">All suppliers</option>
            <option value="unassigned">Unassigned</option>
            {suppliers.data?.items.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {body}
    </div>
  );
}
