import type { MovementType } from "@inventory/shared";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { MOVEMENT_TYPE_LABEL, MOVEMENT_TYPES } from "@/lib/movementType";

import { useMovementAuthors } from "../hooks";
import { ProductFilter } from "./ProductFilter";

export interface MovementsToolbarProps {
  product: string;
  type: MovementType | undefined;
  user: string;
  from: string | undefined;
  to: string | undefined;
  rangeError: boolean;
  isFiltered: boolean;
  onProductChange: (productId: string) => void;
  onTypeChange: (type: MovementType | "") => void;
  onUserChange: (userId: string) => void;
  onFromChange: (day: string) => void;
  onToChange: (day: string) => void;
  onClear: () => void;
}

/** Product, type, user and date-range filters for the ledger. */
export function MovementsToolbar({
  product,
  type,
  user,
  from,
  to,
  rangeError,
  isFiltered,
  onProductChange,
  onTypeChange,
  onUserChange,
  onFromChange,
  onToChange,
  onClear,
}: MovementsToolbarProps) {
  const authors = useMovementAuthors();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <ProductFilter value={product} onChange={onProductChange} />
        <NativeSelect aria-label="Type" value={type ?? ""} onChange={(e) => onTypeChange(e.target.value as MovementType | "")}>
          <option value="">All types</option>
          {MOVEMENT_TYPES.map((option) => (
            <option key={option} value={option}>
              {MOVEMENT_TYPE_LABEL[option]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="User" value={user} onChange={(e) => onUserChange(e.target.value)}>
          <option value="">All users</option>
          {authors.data?.map((author) => (
            <option key={author._id} value={author._id}>
              {author.displayName}
            </option>
          ))}
        </NativeSelect>
        <div className="flex items-center gap-1.5 text-sm">
          <label htmlFor="ledger-from">From</label>
          <Input id="ledger-from" type="date" value={from ?? ""} max={to} onChange={(e) => onFromChange(e.target.value)} className="w-auto" />
        </div>
        <div className="flex items-center gap-1.5 text-sm">
          <label htmlFor="ledger-to">To</label>
          <Input id="ledger-to" type="date" value={to ?? ""} min={from} onChange={(e) => onToChange(e.target.value)} className="w-auto" />
        </div>
        {isFiltered && (
          <Button variant="outline" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
      {rangeError && (
        <p role="alert" className="text-sm text-destructive">
          The “From” date is after the “To” date.
        </p>
      )}
    </div>
  );
}
