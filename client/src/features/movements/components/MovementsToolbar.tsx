import type { MovementType } from "@inventory/shared";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/DatePicker";
import { Dropdown } from "@/components/Dropdown";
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
        <Dropdown<MovementType | "">
          aria-label="Type"
          value={type ?? ""}
          options={[
            { value: "", label: "All types" },
            ...MOVEMENT_TYPES.map((option) => ({ value: option, label: MOVEMENT_TYPE_LABEL[option] })),
          ]}
          onValueChange={onTypeChange}
        />
        <Dropdown
          aria-label="User"
          value={user}
          options={[
            { value: "", label: "All users" },
            ...(authors.data ?? []).map((author) => ({ value: author._id, label: author.displayName })),
          ]}
          onValueChange={onUserChange}
        />
        <div className="flex items-center gap-1.5 text-sm">
          <label htmlFor="ledger-from">From</label>
          <DatePicker id="ledger-from" aria-label="From" value={from} max={to} onValueChange={onFromChange} placeholder="Any day" clearable />
        </div>
        <div className="flex items-center gap-1.5 text-sm">
          <label htmlFor="ledger-to">To</label>
          <DatePicker id="ledger-to" aria-label="To" value={to} min={from} onValueChange={onToChange} placeholder="Any day" clearable />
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
