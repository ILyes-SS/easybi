import type { BoxPlot, ColumnProfile } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";

/** A bar of the chart that was clicked (its rows are shown), or the outliers of the box plot. */
export type Bar = { label: string } | { outliers: true };

/**
 * A tooltip of the app's own, shown while its parent (class `group/tip`, and
 * `relative`) is hovered or has the keyboard focus. Near the edges of a chart
 * it is aligned on that edge, so it stays inside the card.
 */
function Tip({ children, at = 50 }: { children: React.ReactNode; at?: number }) {
  const side = at < 25 ? "left-0" : at > 75 ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span role="tooltip" className={`pointer-events-none absolute bottom-full z-20 mb-1.5 hidden rounded-md border bg-popover px-2 py-1 text-left text-xs whitespace-nowrap text-popover-foreground shadow-md group-hover/tip:block group-focus-visible/tip:block ${side}`}>
      {children}
    </span>
  );
}

const rows = (count: number) => `${formatNumber(count)} row${count === 1 ? "" : "s"}`;

/**
 * Small chart of how a column's values are spread. Plain CSS bars: no chart library is needed for something this small.
 * - text: every value with its count, the most frequent first (the list scrolls)
 * - numbers with few distinct values: one labelled bar per value
 * - other numbers and dates: a histogram; hover a bar to read its range
 * @param onPick when given, clicking a bar (or a value) shows its rows.
 */
export function Distribution({ column, onPick }: { column: ColumnProfile; onPick?: (bar: Bar) => void }) {
  const bars = column.distribution;
  const highest = Math.max(...bars.map((bar) => bar.count), 1);
  const pick = onPick ? "cursor-pointer" : "cursor-default";

  if (column.type === "text" || column.type === "boolean") {
    return (
      <div className="space-y-1">
        <ul className="max-h-44 space-y-px overflow-y-auto pr-1">
          {bars.map((bar) => (
            <li key={bar.label}>
              <button type="button" onClick={() => onPick?.({ label: bar.label })} className={`grid w-full grid-cols-[minmax(0,2fr)_3fr_auto] items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted focus-visible:bg-muted focus-visible:outline-none ${pick}`}>
                {/* Long values wrap instead of being cut: nothing is hidden behind a hover. */}
                <span className="break-words">{bar.label}</span>
                <span className="h-2 rounded-full bg-muted">
                  <span className="block h-2 rounded-full bg-primary/70" style={{ width: `${(100 * bar.count) / highest}%` }} />
                </span>
                <span className="text-muted-foreground tabular-nums">{formatNumber(bar.count)}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          {column.unique > bars.length ? `The ${formatNumber(bars.length)} most frequent of ${formatNumber(column.unique)} values` : `All ${formatNumber(bars.length)} values`}
          {onPick && " · click one to see its rows"}
        </p>
      </div>
    );
  }

  // One bar per value: there is room to write each value and its count.
  const perValue = column.distributionKind === "values";
  return (
    <figure className="space-y-1">
      <div className="flex h-20 items-end gap-0.5">
        {bars.map((bar, index) => (
          <button
            key={bar.label}
            type="button"
            aria-label={`${bar.label}: ${rows(bar.count)}`}
            onClick={() => onPick?.({ label: bar.label })}
            className={`group/tip relative flex h-full min-w-0 flex-1 flex-col justify-end focus-visible:outline-none ${pick}`}
          >
            {perValue && <span className="truncate text-center text-[10px] text-muted-foreground tabular-nums">{formatNumber(bar.count)}</span>}
            <span className="block min-h-px rounded-t-sm bg-primary/70 group-hover/tip:bg-primary group-focus-visible/tip:bg-primary" style={{ height: `${(100 * bar.count) / highest}%` }} />
            <Tip at={(100 * (index + 0.5)) / bars.length}>
              <span className="font-medium">{bar.label}</span>: {rows(bar.count)}
              {onPick && <span className="block text-muted-foreground">Click to see them</span>}
            </Tip>
          </button>
        ))}
      </div>
      {perValue && (
        <div className="flex gap-0.5 text-xs font-medium tabular-nums">
          {bars.map((bar) => (
            <span key={bar.label} className="min-w-0 flex-1 truncate text-center">
              {bar.label}
            </span>
          ))}
        </div>
      )}
      <figcaption className="text-xs text-muted-foreground">
        {perValue ? "Rows for each value" : column.type === "date" ? `Rows per ${column.distributionKind}` : "Rows in each range"} · hover a bar for details{onPick && ", click it to see its rows"}
      </figcaption>
    </figure>
  );
}

/**
 * Box plot of a number column: where the middle half of the values lies (the
 * box, its median as a line), the normal range (the whiskers), and every
 * unusual value as a dot beyond them. The histogram gathers those into its
 * end bars; here each one stands at its own place, however far it is.
 */
export function BoxPlotChart({ box, outliers, onPick }: { box: BoxPlot; outliers: number; onPick?: (bar: Bar) => void }) {
  const start = Math.min(box.low, ...box.outliers);
  const end = Math.max(box.high, ...box.outliers);
  const at = (value: number) => (end === start ? 50 : (100 * (value - start)) / (end - start));
  const spread = box.q3 - box.q1;
  return (
    <figure className="space-y-1">
      <div className="relative h-7">
        {/* The whiskers: a thin line with an end at each side, over the normal range. */}
        <span className="group/tip absolute inset-y-1.5 border-x border-muted-foreground/70" style={{ left: `${at(box.low)}%`, width: `${at(box.high) - at(box.low)}%` }}>
          <span className="absolute inset-x-0 top-1/2 h-px bg-muted-foreground/70" />
          <Tip at={at((box.low + box.high) / 2)}>
            Normal range: {formatNumber(box.low)} to {formatNumber(box.high)}
          </Tip>
        </span>
        <span className="group/tip absolute inset-y-0.5 rounded-sm border border-primary bg-primary/20" style={{ left: `${at(box.q1)}%`, width: `max(${at(box.q3) - at(box.q1)}%, 2px)` }}>
          <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary" style={{ left: spread ? `${(100 * (box.median - box.q1)) / spread}%` : "50%" }} />
          <Tip at={at(box.median)}>
            Middle half of the values: {formatNumber(box.q1)} to {formatNumber(box.q3)}
            <span className="block">Median: {formatNumber(box.median)}</span>
          </Tip>
        </span>
        {box.outliers.map((value) => (
          <button
            key={value}
            type="button"
            aria-label={`Unusual value: ${formatNumber(value)}`}
            onClick={() => onPick?.({ outliers: true })}
            className={`group/tip absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background bg-rose-500 hover:scale-150 focus-visible:scale-150 focus-visible:outline-none ${onPick ? "cursor-pointer" : "cursor-default"}`}
            style={{ left: `${at(value)}%` }}
          >
            <Tip at={at(value)}>
              Unusual value: <span className="font-medium">{formatNumber(value)}</span>
              {onPick && <span className="block text-muted-foreground">Click to see the rows of all of them</span>}
            </Tip>
          </button>
        ))}
      </div>
      <figcaption className="text-xs text-muted-foreground">
        {outliers > 0
          ? `Red dots: ${formatNumber(outliers)} unusual value${outliers === 1 ? "" : "s"}, outside the normal range ${formatNumber(box.low)} to ${formatNumber(box.high)}`
          : "No unusual values: the box is the middle half, the lines the normal range"}
      </figcaption>
    </figure>
  );
}
