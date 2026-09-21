import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";

/** A row of toggle buttons acting as one radio group, with native radio keyboard behaviour. */
export function ChoiceGroup<T extends string>({
  labelId,
  label,
  options,
  value,
  labelOf,
  onChange,
}: {
  labelId: string;
  label: string;
  options: readonly T[];
  value: T;
  labelOf: (option: T) => string;
  onChange: (option: T) => void;
}) {
  // Arrows move the selection and the focus together, wrapping at either end.
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = (options.indexOf(value) + step + options.length) % options.length;
    onChange(options[index]!);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
      [index]?.focus();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-sm font-medium">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={`grid gap-2 ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {options.map((option) => {
          const selected = value === option;
          return (
            <Button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              variant={selected ? "default" : "outline"}
              onClick={() => onChange(option)}
              onKeyDown={onKeyDown}
            >
              {labelOf(option)}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
