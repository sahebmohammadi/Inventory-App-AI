import type { ErrorCode } from "@inventory/shared";
import { Link } from "react-router";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { errorCodeOf } from "@/lib/api";

interface DeleteCatalogItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityLabel: "category" | "supplier";
  name: string;
  /** The product list filtered to this record, linked when the delete is refused. */
  productsHref: string;
  onConfirm: () => void;
  isPending: boolean;
  error: unknown;
}

const IN_USE_CODES: ReadonlySet<unknown> = new Set<ErrorCode>(["CATEGORY_IN_USE", "SUPPLIER_IN_USE"]);

/**
 * Asks before deleting, then stays open to explain a refusal: a record any product uses
 * (archived included) can't be deleted, and the dialog links to those products.
 */
export function DeleteCatalogItemDialog({
  open,
  onOpenChange,
  entityLabel,
  name,
  productsHref,
  onConfirm,
  isPending,
  error,
}: DeleteCatalogItemDialogProps) {
  const inUse = IN_USE_CODES.has(errorCodeOf(error));

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {inUse ? `Can't delete “${name}”` : `Delete ${entityLabel} “${name}”?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {inUse
              ? `Products still use this ${entityLabel}, including any that are archived. Move them to another ${entityLabel} first.`
              : "This can't be undone."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error !== null && !inUse && (
          <p role="alert" className="text-sm text-destructive">
            Could not delete this {entityLabel}. Please try again.
          </p>
        )}
        <AlertDialogFooter>
          {inUse ? (
            <>
              <AlertDialogCancel>Close</AlertDialogCancel>
              <Button asChild>
                <Link to={productsHref}>View products</Link>
              </Button>
            </>
          ) : (
            <>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <Button variant="destructive" disabled={isPending} onClick={onConfirm}>
                {isPending ? "Deleting…" : "Delete"}
              </Button>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
