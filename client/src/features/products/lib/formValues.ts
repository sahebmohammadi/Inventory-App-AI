import { productSchemas } from "@inventory/shared";
import type { ProductCreateInput, ProductListItem, Unit } from "@inventory/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Resolver } from "react-hook-form";

/** The product form's raw values: every input is text, and an empty one means "no value". */
export interface ProductFormValues {
  title: string;
  sku: string;
  category: string;
  supplier: string;
  unit: Unit;
  costPrice: string;
  salePrice: string;
  imageUrl: string;
  openingQuantity: string;
}

export function toFormValues(product?: ProductListItem): ProductFormValues {
  return {
    title: product?.title ?? "",
    sku: product?.sku ?? "",
    category: product?.category._id ?? "",
    supplier: product?.supplier?._id ?? "",
    unit: product?.unit ?? "PCS",
    costPrice: product ? String(product.costPrice) : "",
    salePrice: product ? String(product.salePrice) : "",
    imageUrl: product?.imageUrl ?? "",
    openingQuantity: "",
  };
}

function numberOrUndefined(text: string): number | undefined {
  return text.trim() === "" ? undefined : Number(text);
}

/** Raw text to the contract's shape: blanks become absent, numeric text becomes numbers. */
export function toProductInput(values: ProductFormValues, { isNew }: { isNew: boolean }) {
  return {
    title: values.title,
    sku: values.sku,
    category: values.category || undefined,
    supplier: values.supplier || null,
    unit: values.unit,
    costPrice: numberOrUndefined(values.costPrice),
    salePrice: numberOrUndefined(values.salePrice),
    imageUrl: values.imageUrl.trim() || undefined,
    ...(isNew ? { openingQuantity: numberOrUndefined(values.openingQuantity) } : {}),
  };
}

/** Validates with the shared create schema, so the form can never disagree with the server. */
export function productFormResolver(isNew: boolean): Resolver<ProductFormValues, unknown, ProductCreateInput> {
  const resolve = zodResolver(productSchemas.productCreateSchema);
  return (values, context, options) =>
    resolve(toProductInput(values, { isNew }) as never, context, options as never) as ReturnType<
      Resolver<ProductFormValues, unknown, ProductCreateInput>
    >;
}
