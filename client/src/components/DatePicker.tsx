import { useState } from "react";
import { CalendarIcon, XIcon } from "lucide-react";
import { cn } from "cn";
import type { Matcher } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dateToDay, dayToDate, formatDay } from "@/lib/dates";

export interface DatePickerProps {
  /** A `YYYY-MM-DD` day; `""` or undefined means none chosen. */
  value: string | undefined;
  /** Called with the chosen `YYYY-MM-DD`, or `""` when cleared. */
  onValueChange: (day: string) => void;
  /** Earliest selectable day, inclusive. */
  min?: string;
  /** Latest selectable day, inclusive. */
  max?: string;
  placeholder?: string;
  /** Adds a button that resets the value to `""`. */
  clearable?: boolean;
  id?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * A controlled single-day picker: the app's replacement for `<input type="date">`.
 * Days travel as `YYYY-MM-DD` strings — the same shape the URL filters and forms use —
 * so callers never handle `Date` objects or time zones.
 */
export function DatePicker({
  value,
  onValueChange,
  min,
  max,
  placeholder = "Pick a date",
  clearable = false,
  id,
  disabled,
  className,
  onBlur,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? dayToDate(value) : undefined;
  const display = value ? formatDay(value) : placeholder;
  const { "aria-label": label, ...restAria } = aria;

  const outOfRange: Matcher[] = [];
  if (min) outOfRange.push({ before: dayToDate(min) });
  if (max) outOfRange.push({ after: dayToDate(max) });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) onBlur?.();
  };

  return (
    <div className={cn("relative w-full sm:w-auto", className)}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-start font-normal sm:w-40",
              !value && "text-muted-foreground",
              clearable && value && "pr-8",
            )}
            // A label on the trigger would replace its text, so it carries the value too.
            aria-label={label ? `${label}: ${display}` : undefined}
            {...restAria}
          >
            <CalendarIcon />
            {display}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? (max ? dayToDate(max) : undefined)}
            disabled={outOfRange}
            onSelect={(date) => {
              // Clicking the chosen day again deselects it; a picker keeps its value instead.
              if (!date) return;
              onValueChange(dateToDay(date));
              handleOpenChange(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {clearable && value && !disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Clear ${label ?? "date"}`}
          onClick={() => onValueChange("")}
          className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
