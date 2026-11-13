import { autoTitle } from "@/lib/dashboard/defaults";
import { AGGREGATION_LABELS, type KpiData, type KpiWidget } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";

/** The big number of an indicator card. */
export function KpiValue({ widget, data }: { widget: KpiWidget; data: KpiData }) {
  return (
    <div>
      <p className="text-3xl font-semibold tabular-nums">{data.value === null ? "–" : formatNumber(data.value)}</p>
      {/* When the user renamed the card, remind what the number is. */}
      {widget.title !== autoTitle(widget) && (
        <p className="text-xs text-muted-foreground">
          {widget.agg === "count" ? "number of rows" : `${AGGREGATION_LABELS[widget.agg].toLowerCase()} of ${widget.column}`}
        </p>
      )}
    </div>
  );
}
