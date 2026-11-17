"use client";

import { useState } from "react";
import type { ColumnProfile } from "@/lib/engine/types";
import { forgetLoaded } from "@/components/pipeline/load";
import { ColumnCard } from "./column-card";
import { type Picked, PickedRows } from "./picked-rows";

/** The column cards of a quality report. Clicking a bar of a chart shows its rows on the right. */
export function ColumnExplorer({ datasetId, at, columns, rows }: { datasetId: string; at?: string; columns: ColumnProfile[]; rows: number }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  // A fix applied on the page sends a new report: the rows loaded for the old one are out of date.
  const [shown, setShown] = useState(columns);
  if (shown !== columns) {
    forgetLoaded();
    setShown(columns);
    setPicked(null);
  }
  return (
    <div className={picked ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_28rem]" : ""}>
      <div className={`grid gap-4 sm:grid-cols-2 ${picked ? "" : "lg:grid-cols-3"}`}>
        {columns.map((column) => (
          <ColumnCard key={column.name} column={column} rows={rows} onPick={(bar) => setPicked({ column: column.name, bar })} />
        ))}
      </div>
      {/* Stays in sight while the cards scroll. */}
      {picked && <PickedRows key={JSON.stringify(picked)} datasetId={datasetId} at={at} picked={picked} onClose={() => setPicked(null)} className="rounded-xl border bg-card p-4 lg:sticky lg:top-4 lg:h-[calc(100vh-8rem)]" />}
    </div>
  );
}
