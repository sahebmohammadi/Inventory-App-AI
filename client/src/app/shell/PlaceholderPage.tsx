/** Stands in for a screen until its own task builds it, so every nav target resolves. */
export function PlaceholderPage({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex flex-1 flex-col gap-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{note ?? "This screen isn't built yet."}</p>
    </div>
  );
}
