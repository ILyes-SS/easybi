"use client";

import { Pencil, Trash2, TriangleAlert } from "lucide-react";
import { Chart } from "@/components/charts/chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChartData, KpiData, Widget, WidgetData } from "@/lib/dashboard/types";
import { KpiValue } from "./kpi-card";

/** Draws a widget's content: its chart or number, the reason it failed, or a placeholder while loading. */
export function WidgetBody({ widget, data }: { widget: Widget; data: WidgetData | undefined }) {
  if (!data) return <Skeleton className="size-full min-h-10" />;
  if ("error" in data) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <TriangleAlert className="size-4 shrink-0 text-amber-500" />
        {data.error}
      </p>
    );
  }
  if (widget.kind === "kpi") return <KpiValue widget={widget} data={data as KpiData} />;
  if ((data as ChartData).series.length === 0) return <p className="text-sm text-muted-foreground">No data to show.</p>;
  return <Chart widget={widget} data={data as ChartData} />;
}

/** A card of the dashboard: title, edit and delete buttons, and the widget itself. */
export function WidgetCard(props: { widget: Widget; data: WidgetData | undefined; onEdit: () => void; onDelete: () => void }) {
  const { widget } = props;
  return (
    // min-w-0: lets the card shrink below the width of the chart drawn inside it (phones).
    <article className="group flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4">
      <header className="flex items-start gap-1">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium" title={widget.title}>
          {widget.title}
        </h3>
        {/* Shown on hover or keyboard focus; always visible on touch screens, which cannot hover. */}
        <div className="flex transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${widget.title}`} onClick={props.onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${widget.title}`} onClick={props.onDelete}>
            <Trash2 />
          </Button>
        </div>
      </header>
      <div className={widget.kind === "chart" ? "h-72" : ""}>
        <WidgetBody widget={widget} data={props.data} />
      </div>
    </article>
  );
}
