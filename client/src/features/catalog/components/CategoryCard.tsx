import type { CategoryListItem } from "@inventory/shared";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_PATHS } from "@/lib/appPaths";

import { useDeleteCategory } from "../hooks";
import { productCountLabel } from "../lib/productCountLabel";
import { CatalogCardActions } from "./CatalogCardActions";

export function CategoryCard({ category, onEdit }: { category: CategoryListItem; onEdit: () => void }) {
  const deleteCategory = useDeleteCategory();
  return (
    <Card size="sm" aria-label={category.title} role="article">
      <CardHeader className="grid-cols-[1fr_auto] items-start">
        <CardTitle className="break-words">{category.title}</CardTitle>
        <CatalogCardActions
          id={category._id}
          name={category.title}
          entityLabel="category"
          productsHref={`${APP_PATHS.products}?category=${category._id}`}
          onEdit={onEdit}
          deleteMutation={deleteCategory}
        />
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        <p className="line-clamp-3 text-muted-foreground">{category.description ?? "No description."}</p>
        <p className="text-xs text-muted-foreground">{productCountLabel(category.productCount)}</p>
      </CardContent>
    </Card>
  );
}
