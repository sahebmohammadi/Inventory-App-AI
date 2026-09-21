import {
  CategoryFilterSelect,
  SupplierFilterSelect,
} from "@/features/catalog/components/CatalogFilterSelects";

export interface ProductFilterSelectsProps {
  category: string;
  supplier: string;
  onCategoryChange: (category: string) => void;
  onSupplierChange: (supplier: string) => void;
}

/** The category and supplier filters shared by `/products` and `/archived`. */
export function ProductFilterSelects({
  category,
  supplier,
  onCategoryChange,
  onSupplierChange,
}: ProductFilterSelectsProps) {
  return (
    <>
      <CategoryFilterSelect value={category} onValueChange={onCategoryChange} />
      <SupplierFilterSelect value={supplier} onValueChange={onSupplierChange} />
    </>
  );
}
