import { X } from "lucide-react";
import { useCallback, useState } from "react";

import { SearchInput } from "@/components/SearchInput";
import { Button } from "@/components/ui/button";
import { useProduct, useProducts } from "@/features/products/hooks";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";

const RESULTS_LIMIT = 8;

/**
 * Picks one active product by title or SKU. A product already chosen (say, arriving from a link
 * to an archived one) shows as a chip named by `GET /products/:id`, so the picker itself never
 * needs to list archived products.
 */
export function ProductFilter({ value, onChange }: { value: string; onChange: (productId: string) => void }) {
  const [term, setTerm] = useState("");
  const commitTerm = useCallback((next: string) => setTerm(next.trim()), []);
  const [draft, setDraft] = useDebouncedSearch(term, commitTerm);
  const chosen = useProduct(value || undefined);
  const results = useProducts(
    { search: term, limit: RESULTS_LIMIT, sort: "title", order: "asc" },
    { enabled: term !== "" && !value },
  );

  if (value) {
    const product = chosen.data;
    return (
      <span className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-input pr-1 pl-2.5 text-sm md:h-9">
        {product ? `${product.title} · ${product.sku}` : "Product"}
        <Button variant="ghost" size="icon-xs" aria-label="Clear product filter" onClick={() => onChange("")}>
          <X />
        </Button>
      </span>
    );
  }

  return (
    <div className="relative">
      <SearchInput
        aria-label="Filter by product"
        placeholder="Product title or SKU"
        value={draft}
        onValueChange={setDraft}
      />
      {term !== "" && results.data && (
        <ul
          aria-label="Matching products"
          className="absolute z-10 mt-1 max-h-64 w-full min-w-64 overflow-y-auto rounded-lg border bg-popover p-1 shadow-md"
        >
          {results.data.items.length === 0 ? (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">No matching products.</li>
          ) : (
            results.data.items.map((product) => (
              <li key={product._id}>
                <button
                  type="button"
                  className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    onChange(product._id);
                    setDraft("");
                    setTerm("");
                  }}
                >
                  {product.title} <span className="text-muted-foreground">· {product.sku}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
