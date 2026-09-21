import * as React from "react";
import { cn } from "cn";

export type TableAlign = "start" | "center" | "end";

const ALIGN_CLASS: Record<TableAlign, string> = {
  start: "text-left",
  center: "text-center",
  end: "text-right",
};

/** The bordered, horizontally scrollable frame every table sits in. `caption` is for screen readers. */
function Table({
  caption,
  className,
  children,
  ...props
}: React.ComponentProps<"table"> & { caption: React.ReactNode }) {
  return (
    <div data-slot="table-container" className="overflow-x-auto rounded-xl border">
      <table data-slot="table" className={cn("w-full text-sm", className)} {...props}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead data-slot="table-header" className={cn("border-b bg-muted/40", className)} {...props} />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("divide-y", className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn("align-middle transition-colors hover:bg-muted/30", className)}
      {...props}
    />
  );
}

function TableHead({
  align = "start",
  className,
  ...props
}: Omit<React.ComponentProps<"th">, "align"> & { align?: TableAlign }) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn("px-3 py-2 font-medium whitespace-nowrap", ALIGN_CLASS[align], className)}
      {...props}
    />
  );
}

/** `end` also switches to tabular numerals, since right-aligned columns are numeric. */
function TableCell({
  align = "start",
  className,
  ...props
}: Omit<React.ComponentProps<"td">, "align"> & { align?: TableAlign }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3 py-2",
        ALIGN_CLASS[align],
        align === "end" && "tabular-nums whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
