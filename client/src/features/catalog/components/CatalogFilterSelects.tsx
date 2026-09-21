import { Dropdown, type DropdownProps } from "@/components/Dropdown";

import { useCategoryOptions, useSupplierOptions } from "../hooks";

/** The value that asks for products with no supplier, as the product list endpoint reads it. */
export const UNASSIGNED_SUPPLIER = "unassigned";

type CatalogSelectProps = Omit<DropdownProps, "options">;

/** "All categories" or one category, by id. */
export function CategoryFilterSelect(props: CatalogSelectProps) {
  const categories = useCategoryOptions();
  const options = [
    { value: "", label: "All categories" },
    ...(categories.data ?? []).map((option) => ({ value: option.id, label: option.label })),
  ];
  return <Dropdown aria-label="Category" options={options} {...props} />;
}

interface SupplierSelectProps extends CatalogSelectProps {
  /** The option that stands for "no choice made": "All suppliers" in a filter. */
  emptyLabel?: string;
}

/** One supplier by id, or `UNASSIGNED_SUPPLIER` for "Unassigned". */
export function SupplierFilterSelect({ emptyLabel = "All suppliers", ...props }: SupplierSelectProps) {
  const suppliers = useSupplierOptions();
  const options = [
    { value: "", label: emptyLabel },
    { value: UNASSIGNED_SUPPLIER, label: "Unassigned" },
    ...(suppliers.data ?? []).map((option) => ({ value: option.id, label: option.label })),
  ];
  return <Dropdown aria-label="Supplier" options={options} {...props} />;
}
