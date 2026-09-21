import { settingsSchemas } from "@inventory/shared";

import type { DropdownOption } from "@/components/Dropdown";

const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });

function optionFor(code: string): DropdownOption {
  return { value: code, label: `${code} — ${currencyNames.of(code) ?? code}` };
}

const SUPPORTED_OPTIONS = settingsSchemas.supportedCurrencies.map(optionFor);

/**
 * Every code this browser knows, labelled "EUR — Euro"; typing a letter jumps through the list.
 * The saved currency is always included, even if this browser's list lacks it (the server's list
 * comes from its own ICU data).
 */
export function currencyOptions(saved: string): readonly DropdownOption[] {
  return SUPPORTED_OPTIONS.some((option) => option.value === saved) ? SUPPORTED_OPTIONS : [optionFor(saved), ...SUPPORTED_OPTIONS];
}
