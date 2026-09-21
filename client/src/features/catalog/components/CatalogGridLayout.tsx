import type { UseQueryResult } from "@tanstack/react-query";

import { ListBody, PageHeader } from "@/components/ListPage";
import { ListEmpty, ListSkeleton } from "@/components/ListStates";
import { Pagination } from "@/components/Pagination";

import type { CatalogPage } from "../api";
import type { SortPreset } from "../hooks";
import { CatalogToolbar } from "./CatalogToolbar";

const CATALOG_GRID_CLASS = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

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
  const { search } = listParams;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={title} description={description} />
      <CatalogToolbar
        searchLabel={`Search ${entityPlural}`}
        search={search}
        onSearchChange={listParams.setSearch}
        sortPreset={listParams.sortPreset}
        onSortPresetChange={listParams.setSortPreset}
        addLabel={addLabel}
        onAdd={onAdd}
      />
      <ListBody
        query={listQuery}
        what={entityPlural}
        skeleton={
          <ListSkeleton
            label={`Loading ${entityPlural}`}
            className={CATALOG_GRID_CLASS}
            itemClassName="h-32 w-full rounded-xl"
          />
        }
        isEmpty={(page) => page.items.length === 0}
        empty={
          <ListEmpty
            message={search ? `No ${entityPlural} match “${search}”.` : `No ${entityPlural} yet.`}
            action={
              !search && onAdd ? { label: addLabel, onClick: onAdd, primary: true } : undefined
            }
          />
        }
      >
        {(page) => (
          <>
            <div className={CATALOG_GRID_CLASS}>
              {page.items.map((item) => (
                <div key={item._id} className="flex *:flex-1">
                  {renderCard(item)}
                </div>
              ))}
            </div>
            <Pagination meta={page.meta} onPageChange={listParams.setPage} />
          </>
        )}
      </ListBody>
    </div>
  );
}
