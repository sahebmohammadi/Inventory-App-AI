import type { UseQueryResult } from "@tanstack/react-query";

import type { CatalogPage } from "../api";
import type { SortPreset } from "../hooks";
import { CatalogPagination } from "./CatalogPagination";
import { CatalogToolbar } from "./CatalogToolbar";
import { CATALOG_GRID_CLASS, CatalogEmpty, CatalogGridSkeleton, CatalogLoadError } from "./CatalogListStates";

interface CatalogGridLayoutProps<TItem extends { _id: string }> {
  title: string;
  description: string;
  /** Plural, lower case: "categories". */
  entityPlural: string;
  addLabel: string;
  onAdd?: () => void;
  listParams: {
    search: string;
    sortPreset: SortPreset;
    setSearch: (search: string) => void;
    setSortPreset: (preset: SortPreset) => void;
    setPage: (page: number) => void;
  };
  listQuery: UseQueryResult<CatalogPage<TItem>>;
  renderCard: (item: TItem) => React.ReactNode;
}

/** The page frame both catalog grids share: header, toolbar, the four list states, pagination. */
export function CatalogGridLayout<TItem extends { _id: string }>({
  title,
  description,
  entityPlural,
  addLabel,
  onAdd,
  listParams,
  listQuery,
  renderCard,
}: CatalogGridLayoutProps<TItem>) {
  let body: React.ReactNode;
  if (listQuery.isPending) {
    body = <CatalogGridSkeleton label={`Loading ${entityPlural}`} />;
  } else if (listQuery.isError) {
    body = <CatalogLoadError entityPlural={entityPlural} onRetry={() => void listQuery.refetch()} />;
  } else if (listQuery.data.items.length === 0) {
    body = <CatalogEmpty search={listParams.search} entityPlural={entityPlural} addLabel={addLabel} onAdd={onAdd} />;
  } else {
    body = (
      <>
        <div className={CATALOG_GRID_CLASS} aria-busy={listQuery.isPlaceholderData || undefined}>
          {listQuery.data.items.map((item) => (
            <div key={item._id} className="flex *:flex-1">
              {renderCard(item)}
            </div>
          ))}
        </div>
        <CatalogPagination meta={listQuery.data.meta} onPageChange={listParams.setPage} />
      </>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <CatalogToolbar
        searchLabel={`Search ${entityPlural}`}
        search={listParams.search}
        onSearchChange={listParams.setSearch}
        sortPreset={listParams.sortPreset}
        onSortPresetChange={listParams.setSortPreset}
        addLabel={addLabel}
        onAdd={onAdd}
      />
      {body}
    </div>
  );
}
