import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { SettingsForm } from "../components/SettingsForm";
import { useSettings } from "../hooks";

/** `/app/settings` (PRD §7.14, admin): the low-stock threshold and the currency. */
export function SettingsPage() {
  const settingsQuery = useSettings();

  let body: React.ReactNode;
  if (settingsQuery.isPending) {
    body = <Skeleton className="h-56 w-full" aria-label="Loading settings" />;
  } else if (settingsQuery.isError) {
    body = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">Could not load the settings.</p>
        <Button variant="outline" size="sm" onClick={() => void settingsQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  } else {
    body = (
      <Card>
        <CardHeader>
          <CardTitle>Inventory</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Remount on save elsewhere so the form starts from what the server now holds. */}
          <SettingsForm key={settingsQuery.data.updatedAt} settings={settingsQuery.data} />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-semibold">Settings</h1>
      {body}
    </div>
  );
}
