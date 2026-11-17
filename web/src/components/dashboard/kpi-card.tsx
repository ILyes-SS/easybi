import { autoTitle, formatKpi, kpiMeaning } from "@/lib/dashboard/defaults";
import type { KpiData, KpiWidget } from "@/lib/dashboard/types";

/** The big number of an indicator card. */
export function KpiValue({ widget, data }: { widget: KpiWidget; data: KpiData }) {
  return (
    <div>
      <p className="text-3xl font-semibold tabular-nums">{formatKpi(widget, data.value)}</p>
      {/* When the user renamed the card, remind what the number is. */}
      {widget.title !== autoTitle(widget) && (
        <p className="text-xs text-muted-foreground">
          {kpiMeaning(widget).toLowerCase()}
        </p>
      )}
    </div>
  );
}
