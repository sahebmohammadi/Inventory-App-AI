import { zodResolver } from "@hookform/resolvers/zod";
import { settingsSchemas } from "@inventory/shared";
import type { Settings, SettingsPatchInput } from "@inventory/shared";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Dropdown } from "@/components/Dropdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/dates";

import { useUpdateSettings } from "../hooks";
import { currencyOptions } from "../lib/currencyOptions";

export function SettingsForm({ settings }: { settings: Settings }) {
  const updateSettings = useUpdateSettings();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<SettingsPatchInput>({
    resolver: zodResolver(settingsSchemas.settingsPatchSchema),
    defaultValues: { lowStockThreshold: settings.lowStockThreshold, currency: settings.currency },
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((input) => {
    updateSettings.mutate(input, {
      onSuccess: (saved) => {
        reset({ lowStockThreshold: saved.lowStockThreshold, currency: saved.currency });
        toast.success("Settings saved.");
      },
      onError: () => toast.error("Could not save the settings. Please try again."),
    });
  });

  const threshold = useWatch({ control, name: "lowStockThreshold" });
  const currency = useWatch({ control, name: "currency" });
  const saveDisabled = !isDirty;

  return (
    // A currency change is saved only through its confirmation dialog, so Enter doesn't submit it.
    <form
      onSubmit={dirtyFields.currency ? (event) => event.preventDefault() : onSubmit}
      className="flex flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="lowStockThreshold">Low-stock threshold</Label>
        <Input
          id="lowStockThreshold"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          className="w-32"
          aria-invalid={!!errors.lowStockThreshold}
          aria-describedby="lowStockThreshold-hint"
          {...register("lowStockThreshold", { valueAsNumber: true })}
        />
        <p id="lowStockThreshold-hint" className="text-sm text-muted-foreground">
          {threshold !== undefined && Number.isInteger(threshold) && threshold > 0
            ? `Products with 1–${threshold} units are low stock.`
            : "No product counts as low stock; only empty ones are flagged."}
        </p>
        {errors.lowStockThreshold && (
          <p className="text-sm text-destructive">{errors.lowStockThreshold.message}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="currency">Currency</Label>
        <Controller
          control={control}
          name="currency"
          render={({ field }) => (
            <Dropdown
              id="currency"
              value={field.value ?? ""}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={currencyOptions(settings.currency)}
              className="sm:w-72"
              aria-invalid={!!errors.currency}
              aria-describedby="currency-hint"
            />
          )}
        />
        <p id="currency-hint" className="text-sm text-muted-foreground">
          Changes how amounts are displayed. Existing prices and history are not converted.
        </p>
        {errors.currency && <p className="text-sm text-destructive">{errors.currency.message}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {dirtyFields.currency ? (
          <ConfirmDialog
            trigger={
              <Button type="button" disabled={saveDisabled} loading={updateSettings.isPending}>
                Save
              </Button>
            }
            title="Change the currency?"
            description={`Every amount will be shown in ${currency}. Prices and history keep their numbers; nothing is converted.`}
            confirmLabel="Change currency"
            destructive={false}
            onConfirm={() => void onSubmit()}
          />
        ) : (
          <Button type="submit" disabled={saveDisabled} loading={updateSettings.isPending}>
            Save
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          {settings.updatedBy
            ? `Last updated ${formatDateTime(settings.updatedAt)} by ${settings.updatedBy.displayName}`
            : "Defaults, never edited"}
        </p>
      </div>
    </form>
  );
}
