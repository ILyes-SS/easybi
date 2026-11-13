import type { DistributionBar } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";

/**
 * Tiny chart of how a column's values are spread.
 * Plain CSS bars: no chart library is needed for something this small.
 * - numbers and dates: vertical bars (a histogram), details on hover
 * - text: horizontal bars with the most frequent values
 */
export function Distribution({ bars, labelled }: { bars: DistributionBar[]; labelled: boolean }) {
  const highest = Math.max(...bars.map((bar) => bar.count), 1);
  if (labelled) {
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
  return (
    <div className="flex h-14 items-end gap-0.5">
      {bars.map((bar) => (
        <div
          key={bar.label}
          title={`${bar.label}: ${formatNumber(bar.count)} rows`}
          className="min-h-px flex-1 rounded-t-sm bg-primary/70 hover:bg-primary"
          style={{ height: `${(100 * bar.count) / highest}%` }}
        />
      ))}
    </div>
  );
}
