import { NativeSelect } from "@/components/ui/native-select";

interface PageSizeSelectProps {
  value: number;
  options: readonly number[];
  onChange: (size: number) => void;
}

/** "Rows per page", beside a table's pagination. */
export function PageSizeSelect({ value, options, onChange }: PageSizeSelectProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Rows per page
      <NativeSelect value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {options.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
