"use client";

import { GripVertical, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { Chart } from "@/components/charts/chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChartData, KpiData, Widget, WidgetData } from "@/lib/dashboard/types";
import { KpiValue } from "./kpi-card";

/** Draws a widget's content: its chart or number, the reason it failed, or a placeholder while loading. */
export function WidgetBody(props: { widget: Widget; data: WidgetData | undefined; onPick?: (label: string) => void }) {
  const { widget, data } = props;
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
  const chart = data as ChartData;
  if (!chart.series?.length && !chart.boxes?.length) return <p className="text-sm text-muted-foreground">No data to show.</p>;
  return <Chart widget={widget} data={data as ChartData} onPick={props.onPick} />;
}

/**
 * A card of the dashboard: a title bar (which is also the handle to drag the
 * card), edit and delete buttons, and the widget itself.
 */
export function WidgetCard(props: {
  widget: Widget;
  data: WidgetData | undefined;
  onEdit: () => void;
  onDelete: () => void;
  onPick?: (label: string) => void;
}) {
  const { widget } = props;
  return (
    // min-w-0: lets the card shrink below the width of the chart drawn inside it (phones).
    <article className="group flex h-full min-w-0 flex-col gap-2 rounded-xl border bg-card p-4">
      <header className="drag-handle flex cursor-grab items-start gap-1 active:cursor-grabbing">
        <GripVertical className="mt-0.5 -ml-2 size-4 shrink-0 text-muted-foreground/50" />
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
      <div className="min-h-0 flex-1">
        <WidgetBody widget={widget} data={props.data} onPick={props.onPick} />
      </div>
    </article>
  );
}
