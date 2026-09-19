import type { Category } from "@inventory/shared";
import { useState } from "react";

import { useCan } from "@/features/auth/hooks";

import { CatalogGridLayout } from "../components/CatalogGridLayout";
import { CategoryCard } from "../components/CategoryCard";
import { CategoryFormDialog } from "../components/CategoryFormDialog";
import { useCatalogListParams, useCategories } from "../hooks";

/** Which dialog is open: none, "new", or the category being edited. */
type Editing = null | "new" | Category;

export function CategoriesPage() {
  const listParams = useCatalogListParams("title");
  const categoriesQuery = useCategories(listParams.query);
  const canEdit = useCan("catalog:edit");
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <>
      <CatalogGridLayout
        title="Categories"
        description="Every product belongs to one category."
        entityPlural="categories"
        addLabel="Add category"
        onAdd={canEdit ? () => setEditing("new") : undefined}
        listParams={listParams}
        listQuery={categoriesQuery}
        renderCard={(category) => <CategoryCard category={category} onEdit={() => setEditing(category)} />}
      />
      {editing && (
        <CategoryFormDialog
          category={editing === "new" ? undefined : editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      )}
    </>
  );
}
