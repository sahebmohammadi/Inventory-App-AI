import type { ProductListItem } from "@inventory/shared";

/** A product as a table names it: the title, with the SKU under it. */
export function ProductCell({ product }: { product: Pick<ProductListItem, "title" | "sku"> }) {
  return (
    <div className="flex flex-col">
      <span className="font-medium">{product.title}</span>
      <span className="text-xs text-muted-foreground">{product.sku}</span>
    </div>
  );
}

/** The product image, or an empty frame the same size so rows stay aligned. */
export function ProductThumbnail({ imageUrl }: { imageUrl?: string }) {
  return imageUrl ? (
    <img src={imageUrl} alt="" className="size-10 rounded-md border object-cover" />
  ) : (
    <div className="size-10 rounded-md border bg-muted/40" aria-hidden />
  );
}
