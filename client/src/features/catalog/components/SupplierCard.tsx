import type { SupplierListItem } from "@inventory/shared";
import { AtSign, Mail, MapPin, Phone, User } from "lucide-react";
import { Link } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_PATHS } from "@/lib/appPaths";

import { useDeleteSupplier } from "../hooks";
import { productCountLabel } from "../lib/productCountLabel";
import { CatalogCardActions } from "./CatalogCardActions";

function ContactLine({ icon: Icon, label, children }: { icon: typeof Mail; label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="sr-only">{label}: </span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

export function SupplierCard({ supplier, onEdit }: { supplier: SupplierListItem; onEdit: () => void }) {
  const deleteSupplier = useDeleteSupplier();
  const productsHref = `${APP_PATHS.products}?supplier=${supplier._id}`;
  const hasContact = Boolean(
    supplier.contactPerson || supplier.phone || supplier.email || supplier.telegram || supplier.address,
  );

  return (
    <Card size="sm" aria-label={supplier.name} role="article">
      <CardHeader className="grid-cols-[1fr_auto] items-start">
        <CardTitle className="break-words">{supplier.name}</CardTitle>
        <CatalogCardActions
          id={supplier._id}
          name={supplier.name}
          entityLabel="supplier"
          productsHref={productsHref}
          onEdit={onEdit}
          deleteMutation={deleteSupplier}
        />
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        {hasContact ? (
          <ul className="flex flex-col gap-1">
            {supplier.contactPerson && <ContactLine icon={User} label="Contact">{supplier.contactPerson}</ContactLine>}
            {supplier.phone && (
              <ContactLine icon={Phone} label="Phone">
                <a href={`tel:${supplier.phone}`} className="hover:underline">{supplier.phone}</a>
              </ContactLine>
            )}
            {supplier.email && (
              <ContactLine icon={Mail} label="Email">
                <a href={`mailto:${supplier.email}`} className="hover:underline">{supplier.email}</a>
              </ContactLine>
            )}
            {supplier.telegram && <ContactLine icon={AtSign} label="Telegram">{supplier.telegram}</ContactLine>}
            {supplier.address && <ContactLine icon={MapPin} label="Address">{supplier.address}</ContactLine>}
          </ul>
        ) : (
          <p className="text-muted-foreground">No contact details.</p>
        )}
        {supplier.notes && <p className="line-clamp-2 text-xs text-muted-foreground">{supplier.notes}</p>}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">{productCountLabel(supplier.productCount)}</span>
          <Link to={productsHref} className="font-medium text-primary hover:underline">
            View products
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
