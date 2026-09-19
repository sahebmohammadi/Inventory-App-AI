import { categorySchemas } from "@inventory/shared";
import type { Category, CategoryCreateInput } from "@inventory/shared";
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

import { useCreateCategory, useUpdateCategory } from "../hooks";
import { catalogFormResolver, clearedAsNull, toFormValues, type CatalogFormValues } from "../lib/formValues";
import { CatalogField } from "./CatalogField";

const FIELDS = ["title", "description"] as const;
type CategoryField = (typeof FIELDS)[number];

interface CategoryFormDialogProps {
  onOpenChange: (open: boolean) => void;
  /** Edits this category; creates a new one when absent. */
  category?: Category;
  /** Runs with the saved category — the product form uses it to select a newly created one. */
  onSaved?: (category: Category) => void;
}

/**
 * Add or edit a category. Mount it only while open (it takes its values on mount). Shared by
 * `/categories` and the product form's inline create, so both save the same way.
 */
export function CategoryFormDialog({ onOpenChange, category, onSaved }: CategoryFormDialogProps) {
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CatalogFormValues<CategoryField>, unknown, CategoryCreateInput>({
    resolver: catalogFormResolver(categorySchemas.categoryCreateSchema),
    defaultValues: toFormValues(FIELDS, category),
    mode: "onTouched",
  });

  const callbacks = {
    onSuccess: (saved: Category) => {
      toast.success(category ? "Category updated." : `Category “${saved.title}” added.`);
      onSaved?.(saved);
      onOpenChange(false);
    },
    onError: (error: unknown) => {
      if (errorCodeOf(error) === "DUPLICATE_CATEGORY_TITLE") {
        setError("title", { message: "A category with this title already exists." });
      } else {
        toast.error("Could not save the category. Please try again.");
      }
    },
  };

  const onSubmit = handleSubmit((input) => {
    if (category) {
      updateCategory.mutate({ id: category._id, input: clearedAsNull(input, ["description"]) }, callbacks);
    } else {
      createCategory.mutate(input, callbacks);
    }
  });

  const isPending = createCategory.isPending || updateCategory.isPending;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
          <DialogDescription>Products are filed under exactly one category.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <CatalogField id="category-title" label="Title" error={errors.title?.message}>
            <Input
              id="category-title"
              autoComplete="off"
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? "category-title-error" : undefined}
              {...register("title")}
            />
          </CatalogField>
          <CatalogField id="category-description" label="Description" optional error={errors.description?.message}>
            <Textarea
              id="category-description"
              rows={3}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={errors.description ? "category-description-error" : undefined}
              {...register("description")}
            />
          </CatalogField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : category ? "Save" : "Add category"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
