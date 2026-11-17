import { Badge } from "@/components/ui/badge";
import { ROLE_META } from "@/lib/column-meta";
import type { ColumnProfile } from "@/lib/engine/types";
import { formatDate, formatNumber } from "@/lib/format";
import { type Bar, BoxPlotChart, Distribution } from "./distribution";

/** What kind of numbers a number column holds: "Whole numbers" (1, 2, 3) or "Decimals" (1.5). */
const numberKind = (column: { whole?: boolean }) => (column.whole ? "Whole numbers" : "Decimals");

/** The key figures of a column: lowest, average and highest value, or first and last date. */
function keyFigures(column: ColumnProfile): [string, string][] {
  const { min, max, mean } = column.stats;
  if (column.role === "identifier") return []; // the average of ids means nothing
  if (typeof min === "number" && typeof max === "number") {
    return [["Lowest", formatNumber(min)], ["Average", formatNumber(Number(mean))], ["Highest", formatNumber(max)]];
  }
  if (typeof min === "string" && typeof max === "string") return [["From", formatDate(min)], ["To", formatDate(max)]];
  return [];
}

/** One number with its label, coloured when it signals a problem. With `onClick`, the number is a button. */
function Stat({ label, value, warn, onClick }: { label: string; value: number; warn?: boolean; onClick?: () => void }) {
  const text = `font-medium tabular-nums ${warn ? "text-amber-600 dark:text-amber-400" : ""}`;
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={text}>
        {onClick ? (
          <button type="button" onClick={onClick} className="underline decoration-dotted underline-offset-2 hover:decoration-solid">
            {formatNumber(value)}
          </button>
        ) : (
          formatNumber(value)
        )}
      </dd>
    </div>
  );
}

/**
 * Everything known about one column: what it is, its quality and its distribution.
 * @param onPick when given, clicking a bar of its chart, or its outliers, asks for their rows.
 */
export function ColumnCard({ column, rows, onPick }: { column: ColumnProfile; rows: number; onPick?: (bar: Bar) => void }) {
  const role = ROLE_META[column.role];
  const missingPercent = rows ? (100 * column.missing) / rows : 0;
  const figures = keyFigures(column);
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <header className="flex items-start gap-2">
        <role.icon className={`mt-0.5 size-4 shrink-0 ${role.color}`} />
        <h3 className="min-w-0 flex-1 truncate font-medium" title={column.name}>
          {column.name}
        </h3>
        {column.whole !== undefined && <Badge variant="outline">{numberKind(column)}</Badge>}
        <Badge variant="secondary" title={role.help}>
          {role.label}
        </Badge>
      </header>

      <div className="min-h-14">
        {column.role === "identifier" ? (
          <p className="text-sm text-muted-foreground">Each row has its own value, so there is no distribution to show.</p>
        ) : column.distribution.length > 0 ? (
          <Distribution column={column} onPick={onPick} />
        ) : (
          <p className="text-sm text-muted-foreground">No values</p>
        )}
      </div>
      {column.box && column.role !== "identifier" && <BoxPlotChart box={column.box} outliers={column.outliers} onPick={onPick} />}
      {figures.length > 0 && (
        <dl className="flex gap-2">
          {figures.map(([label, value]) => (
            <div key={label} className="min-w-0 flex-1 rounded-lg bg-muted px-2.5 py-1.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="truncate text-sm font-semibold tabular-nums" title={value}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-3 text-sm">
        <Stat label="Missing" value={column.missing} warn={column.missing > 0} />
        <Stat label="Unique" value={column.unique} />
        <Stat label="Outliers" value={column.outliers} warn={column.outliers > 0} onClick={onPick && column.outliers > 0 ? () => onPick({ outliers: true }) : undefined} />
      </dl>
      {/* Completeness bar: how much of the column is filled in. */}
      <div className="h-1.5 rounded-full bg-amber-400/40" title={`${(100 - missingPercent).toFixed(1)}% filled in`}>
        <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${100 - missingPercent}%` }} />
      </div>
    </article>
  );
}
