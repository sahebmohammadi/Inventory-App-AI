import { Search } from "lucide-react";
import { cn } from "cn";

import { Input } from "@/components/ui/input";

/** The list endpoints' zod schemas reject a longer term with a 400, which would read as a load error. */
export const SEARCH_MAX_LENGTH = 100;

interface SearchInputProps
  extends Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
}

/** A search box with a leading icon. Pair it with `useDebouncedSearch` for a list filter. */
export function SearchInput({ value, onValueChange, className, ...props }: SearchInputProps) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        maxLength={SEARCH_MAX_LENGTH}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className="pl-8"
        {...props}
      />
    </div>
  );
}
