import { useState } from "react";
import { z } from "zod";

import { enumParam, useUrlListState } from "@/lib/useUrlListState";
import { endOfLocalDay, parseDay, startOfLocalDay } from "@/features/movements/lib/dateRange";

import type { DashboardRangeParams } from "../api";
import {
  customRangeError,
  DEFAULT_PRESET,
  localDay,
  presetDays,
  RANGE_PRESETS,
  type RangePreset,
} from "../lib/range";

const presetSchema = z.enum(RANGE_PRESETS);

/**
 * The dashboard's date range, kept in the URL: `?range=7d`, `?range=all`, or `?range=custom&from=…&to=…` with
 * `YYYY-MM-DD` days. Days become the person's local day bounds only when the request is made.
 */
export function useDashboardRange() {
  const { searchParams, update } = useUrlListState();
  // Fixed for the page's life, so the query key doesn't change under a page left open past midnight.
  const [today] = useState(() => localDay(new Date()));

  const preset = enumParam<RangePreset>(searchParams.get("range"), presetSchema) ?? DEFAULT_PRESET;
  const custom = preset === "custom";
  const days = custom
    ? { from: parseDay(searchParams.get("from")), to: parseDay(searchParams.get("to")) }
    : presetDays(preset, today);
  const error = custom ? customRangeError(days.from, days.to, today) : undefined;

  // Only all time leaves `from` out; a custom range without one already has an error.
  const query: DashboardRangeParams | undefined =
    !error && days.to
      ? { ...(days.from ? { from: startOfLocalDay(days.from) } : {}), to: endOfLocalDay(days.to) }
      : undefined;

  return {
    preset,
    from: days.from,
    to: days.to,
    today,
    /** Why a custom range sends no request. */
    error,
    query,
    /** Custom starts from the days on screen, so switching to it changes nothing yet. */
    setPreset: (next: RangePreset) =>
      update(
        next === "custom"
          ? { range: next, from: days.from, to: days.to }
          : { range: next === DEFAULT_PRESET ? undefined : next, from: undefined, to: undefined },
      ),
    setFrom: (next: string) => update({ from: next }),
    setTo: (next: string) => update({ to: next }),
  };
}
