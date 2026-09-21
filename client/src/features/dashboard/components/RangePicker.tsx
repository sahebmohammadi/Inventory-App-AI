import { Dropdown } from "@/components/Dropdown";
import { DatePicker } from "@/components/DatePicker";

import { PRESET_LABEL, RANGE_PRESETS, type RangePreset } from "../lib/range";

interface RangePickerProps {
  preset: RangePreset;
  from: string | undefined;
  to: string | undefined;
  today: string;
  error: string | undefined;
  onPresetChange: (preset: RangePreset) => void;
  onFromChange: (day: string) => void;
  onToChange: (day: string) => void;
}

/** Today · 7 days · 30 days · This month · Custom (PRD §7.8); custom adds two day inputs. */
export function RangePicker({
  preset,
  from,
  to,
  today,
  error,
  onPresetChange,
  onFromChange,
  onToChange,
}: RangePickerProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown<RangePreset>
          aria-label="Date range"
          value={preset}
          options={RANGE_PRESETS.map((option) => ({ value: option, label: PRESET_LABEL[option] }))}
          onValueChange={onPresetChange}
        />
        {preset === "custom" && (
          <>
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor="dashboard-from">From</label>
              <DatePicker
                id="dashboard-from"
                aria-label="From"
                value={from}
                max={to ?? today}
                onValueChange={onFromChange}
              />
            </div>
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor="dashboard-to">To</label>
              <DatePicker
                id="dashboard-to"
                aria-label="To"
                value={to}
                min={from}
                max={today}
                onValueChange={onToChange}
              />
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
