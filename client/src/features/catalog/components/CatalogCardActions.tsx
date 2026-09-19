import type { UseMutationResult } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/hooks";

import { DeleteCatalogItemDialog } from "./DeleteCatalogItemDialog";

interface CatalogCardActionsProps {
  id: string;
  name: string;
  entityLabel: "category" | "supplier";
  productsHref: string;
  onEdit: () => void;
  deleteMutation: UseMutationResult<void, Error, string>;
}

/** Edit (catalog:edit) and Delete (catalog:delete) on a catalog card, each shown only when allowed. */
export function CatalogCardActions({
  id,
  name,
  entityLabel,
  productsHref,
  onEdit,
  deleteMutation,
}: CatalogCardActionsProps) {
  const canEdit = useCan("catalog:edit");
  const canDelete = useCan("catalog:delete");
  const [confirming, setConfirming] = useState(false);

  function openDelete() {
    deleteMutation.reset();
    setConfirming(true);
  }

  function confirmDelete() {
    deleteMutation.mutate(id, {
      onSuccess: () => {
        setConfirming(false);
        toast.success(`Deleted “${name}”.`);
      },
    });
  }

  if (!canEdit && !canDelete) return null;
  return (
    <div className="flex gap-1">
      {canEdit && (
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${name}`} onClick={onEdit}>
          <Pencil />
        </Button>
      )}
      {canDelete && (
        <>
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} onClick={openDelete}>
            <Trash2 />
          </Button>
          <DeleteCatalogItemDialog
            open={confirming}
            onOpenChange={setConfirming}
            entityLabel={entityLabel}
            name={name}
            productsHref={productsHref}
            onConfirm={confirmDelete}
            isPending={deleteMutation.isPending}
            error={deleteMutation.error}
          />
        </>
      )}
    </div>
  );
}
