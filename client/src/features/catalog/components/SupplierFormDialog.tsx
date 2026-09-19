import { supplierSchemas } from "@inventory/shared";
import type { Supplier, SupplierCreateInput } from "@inventory/shared";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorCodeOf } from "@/lib/api";

import { useCreateSupplier, useUpdateSupplier } from "../hooks";
import { catalogFormResolver, clearedAsNull, toFormValues, type CatalogFormValues } from "../lib/formValues";
import { CatalogField } from "./CatalogField";

const CONTACT_FIELDS = ["contactPerson", "phone", "telegram", "email", "address", "notes"] as const;
const FIELDS = ["name", ...CONTACT_FIELDS] as const;
type SupplierField = (typeof FIELDS)[number];

const INPUTS: { field: Exclude<SupplierField, "name" | "address" | "notes">; label: string; type: string; autoComplete: string; placeholder?: string }[] = [
  { field: "contactPerson", label: "Contact person", type: "text", autoComplete: "off" },
  { field: "phone", label: "Phone", type: "tel", autoComplete: "off" },
  { field: "email", label: "Email", type: "email", autoComplete: "off" },
  { field: "telegram", label: "Telegram", type: "text", autoComplete: "off", placeholder: "@handle" },
];

interface SupplierFormDialogProps {
  onOpenChange: (open: boolean) => void;
  /** Edits this supplier; creates a new one when absent. */
  supplier?: Supplier;
  /** Runs with the saved supplier — the product form uses it to select a newly created one. */
  onSaved?: (supplier: Supplier) => void;
}

/**
 * Add or edit a supplier. Mount it only while open (it takes its values on mount). Shared by
 * `/suppliers` and the product form's inline create, so both save the same way.
 */
export function SupplierFormDialog({ onOpenChange, supplier, onSaved }: SupplierFormDialogProps) {
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CatalogFormValues<SupplierField>, unknown, SupplierCreateInput>({
    resolver: catalogFormResolver(supplierSchemas.supplierCreateSchema),
    defaultValues: toFormValues(FIELDS, supplier),
    mode: "onTouched",
  });

  const callbacks = {
    onSuccess: (saved: Supplier) => {
      toast.success(supplier ? "Supplier updated." : `Supplier “${saved.name}” added.`);
      onSaved?.(saved);
      onOpenChange(false);
    },
    onError: (error: unknown) => {
      if (errorCodeOf(error) === "DUPLICATE_SUPPLIER_NAME") {
        setError("name", { message: "A supplier with this name already exists." });
      } else {
        toast.error("Could not save the supplier. Please try again.");
      }
    },
  };

  const onSubmit = handleSubmit((input) => {
    if (supplier) {
      updateSupplier.mutate({ id: supplier._id, input: clearedAsNull(input, CONTACT_FIELDS) }, callbacks);
    } else {
      createSupplier.mutate(input, callbacks);
    }
  });

  const isPending = createSupplier.isPending || updateSupplier.isPending;
  const fieldProps = (field: SupplierField) => ({
    id: `supplier-${field}`,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `supplier-${field}-error` : undefined,
    ...register(field),
  });

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{supplier ? "Edit supplier" : "New supplier"}</DialogTitle>
          <DialogDescription>Only the name is required.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <CatalogField id="supplier-name" label="Name" error={errors.name?.message}>
            <Input autoComplete="off" {...fieldProps("name")} />
          </CatalogField>
          <div className="grid gap-4 sm:grid-cols-2">
            {INPUTS.map(({ field, label, type, autoComplete, placeholder }) => (
              <CatalogField key={field} id={`supplier-${field}`} label={label} optional error={errors[field]?.message}>
                <Input type={type} autoComplete={autoComplete} placeholder={placeholder} {...fieldProps(field)} />
              </CatalogField>
            ))}
          </div>
          <CatalogField id="supplier-address" label="Address" optional error={errors.address?.message}>
            <Textarea rows={2} {...fieldProps("address")} />
          </CatalogField>
          <CatalogField id="supplier-notes" label="Notes" optional error={errors.notes?.message}>
            <Textarea rows={3} {...fieldProps("notes")} />
          </CatalogField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : supplier ? "Save" : "Add supplier"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
