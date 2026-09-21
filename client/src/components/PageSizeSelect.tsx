import { useId } from "react";

import { Dropdown } from "@/components/Dropdown";

interface PageSizeSelectProps {
  value: number;
  options: readonly number[];
  onChange: (size: number) => void;
}

/** "Rows per page", beside a table's pagination. */
export function PageSizeSelect({ value, options, onChange }: PageSizeSelectProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <label htmlFor={id}>Rows per page</label>
      <Dropdown
        id={id}
        value={String(value)}
        options={options.map((size) => ({ value: String(size), label: String(size) }))}
        onValueChange={(size) => onChange(Number(size))}
        className="w-auto"
      />
    </div>
  );
}
