import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useSuppliers } from "@/features/catalog/hooks";

import { useAssignSupplier } from "../hooks";

interface BulkAssignSupplierProps {
  selectedIds: string[];
  onDone: () => void;
}

/** The "Assign supplier" bar over the selected rows; "Unassigned" clears their supplier. */
export function BulkAssignSupplier({ selectedIds, onDone }: BulkAssignSupplierProps) {
  const suppliers = useSuppliers({ limit: 100, sort: "name", order: "asc" });
  const assign = useAssignSupplier();
  const [choice, setChoice] = useState("");

  function apply() {
    assign.mutate(
      { productIds: selectedIds, supplierId: choice === "unassigned" ? null : choice },
      {
        onSuccess: ({ updated }) => {
          toast.success(`Supplier updated on ${updated} product${updated === 1 ? "" : "s"}.`);
          onDone();
        },
        onError: () => toast.error("Could not assign the supplier. Some products may have changed."),
      },
    );
  }

  return (
    <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2">
      <span className="text-sm">{selectedIds.length} selected</span>
      <NativeSelect aria-label="Assign supplier" value={choice} onChange={(e) => setChoice(e.target.value)}>
        <option value="">Assign supplier…</option>
        <option value="unassigned">Unassigned</option>
        {suppliers.data?.items.map((supplier) => (
          <option key={supplier._id} value={supplier._id}>
            {supplier.name}
          </option>
        ))}
      </NativeSelect>
      <Button size="sm" disabled={!choice || assign.isPending} onClick={apply}>
        Apply
      </Button>
      <Button size="sm" variant="ghost" onClick={onDone}>
        Clear selection
      </Button>
    </div>
  );
}
