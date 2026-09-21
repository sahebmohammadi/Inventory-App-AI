import { Plus } from "lucide-react";
import { forwardRef } from "react";

import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

interface RefSelectProps extends Omit<React.ComponentProps<"select">, "children"> {
  options: { id: string; label: string }[];
  placeholder: string;
  /** Opens the shared inline-create dialog for this kind of record. */
  onCreate: () => void;
  createLabel: string;
}

/** A category or supplier picker with an inline "new" button beside it. */
export const RefSelect = forwardRef<HTMLSelectElement, RefSelectProps>(function RefSelect(
  { options, placeholder, onCreate, createLabel, ...props },
  ref,
) {
  return (
    <div className="flex gap-2">
      <NativeSelect ref={ref} className="min-w-0 flex-1" {...props}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
      <Button type="button" variant="outline" size="sm" onClick={onCreate}>
        <Plus />
        {createLabel}
      </Button>
    </div>
  );
});
