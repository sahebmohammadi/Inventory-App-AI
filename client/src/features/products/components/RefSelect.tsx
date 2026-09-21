import { Plus } from "lucide-react";

import { Dropdown, type DropdownProps } from "@/components/Dropdown";
import { Button } from "@/components/ui/button";

interface RefSelectProps extends Omit<DropdownProps, "options"> {
  options: { id: string; label: string }[];
  placeholder: string;
  /** Offers the placeholder as a choice too, so a picked value can be cleared back to "". */
  clearable?: boolean;
  /** Opens the shared inline-create dialog for this kind of record. */
  onCreate: () => void;
  createLabel: string;
}

/** A category or supplier picker with an inline "new" button beside it. */
export function RefSelect({ options, placeholder, clearable, onCreate, createLabel, ...props }: RefSelectProps) {
  return (
    <div className="flex gap-2">
      <Dropdown
        className="min-w-0 flex-1 sm:w-full"
        placeholder={placeholder}
        options={[
          ...(clearable ? [{ value: "", label: placeholder }] : []),
          ...options.map((option) => ({ value: option.id, label: option.label })),
        ]}
        {...props}
      />
      <Button type="button" variant="outline" size="sm" onClick={onCreate}>
        <Plus />
        {createLabel}
      </Button>
    </div>
  );
}
