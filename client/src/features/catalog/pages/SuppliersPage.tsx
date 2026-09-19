import type { Supplier } from "@inventory/shared";
import { useState } from "react";

import { useCan } from "@/features/auth/hooks";

import { CatalogGridLayout } from "../components/CatalogGridLayout";
import { SupplierCard } from "../components/SupplierCard";
import { SupplierFormDialog } from "../components/SupplierFormDialog";
import { useCatalogListParams, useSuppliers } from "../hooks";

/** Which dialog is open: none, "new", or the supplier being edited. */
type Editing = null | "new" | Supplier;

export function SuppliersPage() {
  const listParams = useCatalogListParams("name");
  const suppliersQuery = useSuppliers(listParams.query);
  const canEdit = useCan("catalog:edit");
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <>
      <CatalogGridLayout
        title="Suppliers"
        description="Who you buy from. A product has at most one supplier."
        entityPlural="suppliers"
        addLabel="Add supplier"
        onAdd={canEdit ? () => setEditing("new") : undefined}
        listParams={listParams}
        listQuery={suppliersQuery}
        renderCard={(supplier) => <SupplierCard supplier={supplier} onEdit={() => setEditing(supplier)} />}
      />
      {editing && (
        <SupplierFormDialog
          supplier={editing === "new" ? undefined : editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      )}
    </>
  );
}
