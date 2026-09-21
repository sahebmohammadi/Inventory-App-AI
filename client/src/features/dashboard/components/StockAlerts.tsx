import { Link } from "react-router";

import { ListLoadError, ListSkeleton } from "@/components/ListStates";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StockBadge } from "@/features/products/components/StockBadge";
import { APP_PATHS } from "@/lib/appPaths";

import { useDashboardAlerts } from "../hooks";

const productsWith = (param: string, value: string) =>
  `${APP_PATHS.products}?${new URLSearchParams({ [param]: value }).toString()}`;

/** Active products at or below the threshold, out of stock first (PRD §7.8). */
export function StockAlerts() {
  const alerts = useDashboardAlerts();

  return (
    <section aria-labelledby="stock-alerts-heading" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 id="stock-alerts-heading" className="text-sm font-medium">
        Stock alerts
      </h2>
      {alerts.isPending ? (
        <ListSkeleton label="Loading stock alerts" itemClassName="h-9 w-full rounded-lg" />
      ) : alerts.isError ? (
        <ListLoadError what="stock alerts" onRetry={() => void alerts.refetch()} />
      ) : alerts.data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing is low on stock.</p>
      ) : (
        <Table caption="Products to restock">
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>On hand</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {alerts.data.map((product) => (
              <TableRow key={product._id}>
                <TableCell>
                  <Link to={productsWith("search", product.sku)} className="font-medium hover:underline">
                    {product.title}
                  </Link>
                  <div className="text-xs text-muted-foreground">{product.sku}</div>
                </TableCell>
                <TableCell align="end">
                  {product.quantity.toLocaleString()} {product.unit}
                </TableCell>
                <TableCell>
                  <StockBadge product={product} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div className="flex flex-wrap gap-4 text-sm">
        <Link to={productsWith("stockStatus", "low_stock")} className="text-primary hover:underline">
          View low stock
        </Link>
        <Link to={productsWith("stockStatus", "out_of_stock")} className="text-primary hover:underline">
          View out of stock
        </Link>
      </div>
    </section>
  );
}
