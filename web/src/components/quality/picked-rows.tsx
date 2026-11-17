"use client";

import { X } from "lucide-react";
import { useLoaded } from "@/components/pipeline/load";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { TablePreview } from "@/lib/engine/types";
import type { Bar } from "./distribution";
import { PreviewTable } from "./preview-table";

/** A bar clicked in the chart of a column. */
export type Picked = { column: string; bar: Bar };

/** What the picked rows are, in a sentence. */
export function pickedTitle({ column, bar }: Picked) {
  return "label" in bar ? `Rows where "${column}" is ${bar.label}` : `Rows with an unusual value in "${column}"`;
}

/**
 * The rows behind a bar of a quality report's chart, beside it.
 * @param at the step whose data the report describes ("source" = the file).
 */
export function PickedRows({ datasetId, at, picked, onClose, className = "" }: { datasetId: string; at?: string; picked: Picked; onClose: () => void; className?: string }) {
  const query = new URLSearchParams({ column: picked.column, ...(at ? { step: at } : {}), ...("label" in picked.bar ? { label: picked.bar.label } : { outliers: "1" }) });
  const [table, error] = useLoaded<TablePreview>(`/api/datasets/${datasetId}/rows?${query}`);
  return (
    <section className={`flex min-h-0 min-w-0 flex-col gap-3 ${className}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Rows of the chart</h3>
          <p className="text-sm">{pickedTitle(picked)}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close these rows" onClick={onClose}>
          <X />
        </Button>
      </div>
      {error && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{error}</p>}
      {!table && !error && <Skeleton className="h-80 rounded-xl" />}
      {table && <PreviewTable columns={table.columns} rows={table.rows} total={table.rowCount} transposed className="h-80 shrink-0 lg:h-auto lg:min-h-40 lg:flex-1" />}
    </section>
  );
}
