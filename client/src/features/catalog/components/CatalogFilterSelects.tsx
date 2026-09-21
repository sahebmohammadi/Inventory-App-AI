import { NativeSelect } from "@/components/ui/native-select";

import { useCategoryOptions, useSupplierOptions } from "../hooks";

/** The value that asks for products with no supplier, as the product list endpoint reads it. */
export const UNASSIGNED_SUPPLIER = "unassigned";

interface CatalogSelectProps extends Omit<React.ComponentProps<"select">, "onChange" | "children"> {
  value: string;
  onValueChange: (id: string) => void;
}

/** "All categories" or one category, by id. */
export function CategoryFilterSelect({ value, onValueChange, ...props }: CatalogSelectProps) {
  const categories = useCategoryOptions();
  return (
    <NativeSelect
      aria-label="Category"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      {...props}
    >
      <option value="">All categories</option>
      {categories.data?.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}

interface SupplierSelectProps extends CatalogSelectProps {
  /** The option that stands for "no choice made": "All suppliers" in a filter. */
  emptyLabel?: string;
}

/** One supplier by id, or `UNASSIGNED_SUPPLIER` for "Unassigned". */
export function SupplierFilterSelect({
  value,
  onValueChange,
  emptyLabel = "All suppliers",
  ...props
}: SupplierSelectProps) {
  const suppliers = useSupplierOptions();
  return (
    <NativeSelect
      aria-label="Supplier"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      {...props}
    >
      <option value="">{emptyLabel}</option>
      <option value={UNASSIGNED_SUPPLIER}>Unassigned</option>
      {suppliers.data?.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}
