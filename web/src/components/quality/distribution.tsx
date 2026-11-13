import type { ColumnProfile } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";

/**
 * Small chart of how a column's values are spread.
 * Plain CSS bars: no chart library is needed for something this small.
 * - text: horizontal bars with the most frequent values
 * - numbers with few distinct values: one labelled bar per value
 * - other numbers and dates: a histogram with its range written underneath
 */
export function Distribution({ column }: { column: ColumnProfile }) {
  const bars = column.distribution;
  const highest = Math.max(...bars.map((bar) => bar.count), 1);

  if (column.type === "text" || column.type === "boolean") {
    return (
      <ul className="space-y-1">
        {bars.slice(0, 5).map((bar) => (
          <li key={bar.label} className="grid grid-cols-[minmax(0,2fr)_3fr_auto] items-center gap-2 text-xs">
            <span className="truncate" title={bar.label}>
              {bar.label}
            </span>
            <span className="h-2 rounded-full bg-muted">
              <span className="block h-2 rounded-full bg-primary/70" style={{ width: `${(100 * bar.count) / highest}%` }} />
            </span>
            <span className="tabular-nums text-muted-foreground">{formatNumber(bar.count)}</span>
          </li>
        ))}
      </ul>
    );
  }

  // One bar per value: there is room to write each value and its count.
  const perValue = column.distributionKind === "values";
  return (
    <figure className="space-y-1">
      <div className="flex h-20 items-end gap-0.5">
        {bars.map((bar) => (
          <div key={bar.label} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${bar.label}: ${formatNumber(bar.count)} rows`}>
            {perValue && <span className="truncate text-center text-[10px] text-muted-foreground tabular-nums">{formatNumber(bar.count)}</span>}
            <div className="min-h-px rounded-t-sm bg-primary/70 hover:bg-primary" style={{ height: `${(100 * bar.count) / highest}%` }} />
          </div>
        ))}
      </div>
      {perValue ? (
        <div className="flex gap-0.5 text-xs font-medium tabular-nums">
          {bars.map((bar) => (
            <span key={bar.label} className="min-w-0 flex-1 truncate text-center">
              {bar.label}
            </span>
          ))}
        </div>
      ) : (
        // Too many bars to label each one: write where the axis starts and ends.
        <div className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>{bars[0].label}</span>
          <span>{bars.at(-1)?.label}</span>
        </div>
      )}
      <figcaption className="text-xs text-muted-foreground">
        {perValue ? "Rows for each value" : column.type === "date" ? `Rows per ${column.distributionKind}` : "Rows in each range · hover a bar for details"}
      </figcaption>
    </figure>
  );
}
