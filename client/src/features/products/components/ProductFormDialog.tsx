import type { Category, ProductCreateInput, ProductListItem, Supplier, Unit } from "@inventory/shared";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Dropdown } from "@/components/Dropdown";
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
import { CatalogField } from "@/features/catalog/components/CatalogField";
import { CategoryFormDialog } from "@/features/catalog/components/CategoryFormDialog";
import { SupplierFormDialog } from "@/features/catalog/components/SupplierFormDialog";
import { errorCodeOf } from "@/lib/api";

import { useCreateProduct, useUpdateProduct } from "../hooks";
import { productFormResolver, toFormValues, type ProductFormValues } from "../lib/formValues";
import { productErrorMessage } from "../lib/productErrors";
import { ProductRefFields } from "./ProductRefFields";
import { ImagePreview } from "./ImagePreview";

const UNIT_OPTIONS = (["PCS", "KG", "G", "L", "BOX", "PACK"] as const satisfies readonly Unit[]).map(
  (unit) => ({ value: unit, label: unit }),
);

interface ProductFormDialogProps {
  onOpenChange: (open: boolean) => void;
  /** Edits this product; creates a new one when absent. */
  product?: ProductListItem;
}

/**
 * Add or edit a product. Mount it only while open (it takes its values on mount). Quantity is
 * never a field: an opening quantity on create becomes a RECEIVE movement on the server.
 */
export function ProductFormDialog({ onOpenChange, product }: ProductFormDialogProps) {
  const isNew = !product;
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const [creating, setCreating] = useState<"category" | "supplier" | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors },
  } = useForm<ProductFormValues, unknown, ProductCreateInput>({
    resolver: productFormResolver(isNew),
    defaultValues: toFormValues(product),
    mode: "onTouched",
  });

  const onError = (error: unknown) => {
    if (errorCodeOf(error) === "DUPLICATE_SKU") {
      setError("sku", { message: "A product with this SKU already exists." });
    } else {
      toast.error(productErrorMessage(error, "Could not save the product. Please try again."));
    }
  };

  const submit = handleSubmit((input) => {
    if (product) {
      const { openingQuantity: _notEditable, ...fields } = input;
      updateProduct.mutate(
        { id: product._id, input: { ...fields, imageUrl: fields.imageUrl ?? null } },
        {
          onSuccess: () => {
            toast.success("Product updated.");
            onOpenChange(false);
          },
          onError,
        },
      );
    } else {
      createProduct.mutate(input, {
        onSuccess: (saved) => {
          toast.success(`Product “${saved.title}” added.`);
          onOpenChange(false);
        },
        onError,
      });
    }
  });

  const isPending = createProduct.isPending || updateProduct.isPending;
  const imageUrl = useWatch({ control, name: "imageUrl" });

  const fieldProps = (name: keyof ProductFormValues) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `product-${name}-error` : undefined,
  });

  return (
    <>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{product ? "Edit product" : "New product"}</DialogTitle>
            <DialogDescription>
              {product
                ? "Stock on hand changes through movements, not from this form."
                : "An opening quantity is recorded as a first stock receipt in your name."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <CatalogField id="product-title" label="Title" error={errors.title?.message}>
              <Input id="product-title" autoComplete="off" {...fieldProps("title")} {...register("title")} />
            </CatalogField>
            <CatalogField id="product-sku" label="SKU" error={errors.sku?.message}>
              <Input id="product-sku" autoComplete="off" className="uppercase" {...fieldProps("sku")} {...register("sku")} />
            </CatalogField>
            <ProductRefFields control={control} errors={errors} onCreate={setCreating} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <CatalogField id="product-unit" label="Unit" error={errors.unit?.message}>
                <Controller
                  control={control}
                  name="unit"
                  render={({ field }) => (
                    <Dropdown
                      id="product-unit"
                      className="sm:w-full"
                      options={UNIT_OPTIONS}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              </CatalogField>
              <CatalogField id="product-costPrice" label="Cost price" error={errors.costPrice?.message}>
                <Input id="product-costPrice" inputMode="decimal" {...fieldProps("costPrice")} {...register("costPrice")} />
              </CatalogField>
              <CatalogField id="product-salePrice" label="Sale price" error={errors.salePrice?.message}>
                <Input id="product-salePrice" inputMode="decimal" {...fieldProps("salePrice")} {...register("salePrice")} />
              </CatalogField>
            </div>
            <CatalogField id="product-imageUrl" label="Image URL" optional error={errors.imageUrl?.message}>
              <Input id="product-imageUrl" type="url" autoComplete="off" {...fieldProps("imageUrl")} {...register("imageUrl")} />
              <ImagePreview url={imageUrl} />
            </CatalogField>
            {isNew && (
              <CatalogField id="product-openingQuantity" label="Opening quantity" optional error={errors.openingQuantity?.message}>
                <Input
                  id="product-openingQuantity"
                  inputMode="numeric"
                  {...fieldProps("openingQuantity")}
                  {...register("openingQuantity")}
                />
              </CatalogField>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving…" : product ? "Save" : "Add product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {creating === "category" && (
        <CategoryFormDialog
          onOpenChange={(open) => !open && setCreating(null)}
          onSaved={(saved: Category) => setValue("category", saved._id, { shouldValidate: true })}
        />
      )}
      {creating === "supplier" && (
        <SupplierFormDialog
          onOpenChange={(open) => !open && setCreating(null)}
          onSaved={(saved: Supplier) => setValue("supplier", saved._id)}
        />
      )}
    </>
  );
}
