import type { ProductCreateInput } from "@inventory/shared";
import { Controller, type Control, type FieldErrors } from "react-hook-form";

import { CatalogField } from "@/features/catalog/components/CatalogField";
import { useCategoryOptions, useSupplierOptions } from "@/features/catalog/hooks";

import type { ProductFormValues } from "../lib/formValues";
import { RefSelect } from "./RefSelect";

type RefField = "category" | "supplier";

interface ProductRefFieldsProps {
  control: Control<ProductFormValues, unknown, ProductCreateInput>;
  errors: FieldErrors<ProductFormValues>;
  /** Opens the inline-create dialog for a new category or supplier. */
  onCreate: (kind: RefField) => void;
}

const FIELDS = {
  category: { label: "Category", placeholder: "Select a category", optional: false },
  supplier: { label: "Supplier", placeholder: "Unassigned", optional: true },
} as const;

/** The product form's category and supplier pickers, each with an inline "New" button. */
export function ProductRefFields({ control, errors, onCreate }: ProductRefFieldsProps) {
  const options = { category: useCategoryOptions(), supplier: useSupplierOptions() };

  return (["category", "supplier"] as const).map((name) => {
    const id = `product-${name}`;
    const error = errors[name]?.message;
    const { label, placeholder, optional } = FIELDS[name];
    return (
      <CatalogField key={name} id={id} label={label} optional={optional} error={error}>
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <RefSelect
              id={id}
              placeholder={placeholder}
              clearable={optional}
              options={options[name].data ?? []}
              onCreate={() => onCreate(name)}
              createLabel="New"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      </CatalogField>
    );
  });
}
