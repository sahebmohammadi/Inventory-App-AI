import { cn } from "cn";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface DropdownProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly DropdownOption<T>[];
  /** Shown when `value` matches no option. */
  placeholder?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

// Radix reserves "" on an item for clearing the selection, but our filters use "" to mean
// "all". Options with an empty value travel through Radix under this stand-in instead.
const EMPTY_VALUE = "__dropdown-empty__";

/** A controlled single-choice dropdown: the app's replacement for a native `<select>`. */
export function Dropdown<T extends string = string>({
  value,
  onValueChange,
  options,
  placeholder,
  id,
  name,
  disabled,
  className,
  onBlur,
  ...aria
}: DropdownProps<T>) {
  const hasEmptyOption = options.some((option) => option.value === "");
  const toRadix = (optionValue: string) => (optionValue === "" ? EMPTY_VALUE : optionValue);
  const fromRadix = (radixValue: string) =>
    options.find((option) => toRadix(option.value) === radixValue)?.value;

  return (
    <Select
      value={value === "" && !hasEmptyOption ? "" : toRadix(value)}
      onValueChange={(radixValue) => {
        const next = fromRadix(radixValue);
        if (next !== undefined) onValueChange(next);
      }}
      name={name}
      disabled={disabled}
      onOpenChange={(open) => !open && onBlur?.()}
    >
      <SelectTrigger id={id} className={cn("w-full sm:w-auto", className)} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={toRadix(option.value)} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
