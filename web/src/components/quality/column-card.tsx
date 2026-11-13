import { Badge } from "@/components/ui/badge";
import { ROLE_META } from "@/lib/column-meta";
import type { ColumnProfile } from "@/lib/engine/types";
import { formatDate, formatNumber } from "@/lib/format";
import { Distribution } from "./distribution";

/** "min – max" line under a column's chart, for numbers and dates. */
function rangeText(column: ColumnProfile): string | null {
  if (column.role === "identifier") return null; // the average of ids means nothing
  const { min, max, mean } = column.stats;
  if (typeof min === "number" && typeof max === "number") {
    return `${formatNumber(min)} to ${formatNumber(max)} · average ${formatNumber(Number(mean))}`;
  }
  if (typeof min === "string" && typeof max === "string") return `${formatDate(min)} to ${formatDate(max)}`;
  return null;
}

/** One number with its label, coloured when it signals a problem. */
function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`font-medium tabular-nums ${warn ? "text-amber-600 dark:text-amber-400" : ""}`}>{formatNumber(value)}</dd>
    </div>
  );
}

/** Everything known about one column: what it is, its quality and its distribution. */
export function ColumnCard({ column, rows }: { column: ColumnProfile; rows: number }) {
  const role = ROLE_META[column.role];
  const missingPercent = rows ? (100 * column.missing) / rows : 0;
  const range = rangeText(column);
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <header className="flex items-start gap-2">
        <role.icon className={`mt-0.5 size-4 shrink-0 ${role.color}`} />
        <h3 className="min-w-0 flex-1 truncate font-medium" title={column.name}>
          {column.name}
        </h3>
        <Badge variant="secondary" title={role.help}>
          {role.label}
        </Badge>
      </header>

      <div className="min-h-14">
        {column.role === "identifier" ? (
          <p className="text-sm text-muted-foreground">Each row has its own value, so there is no distribution to show.</p>
        ) : column.distribution.length > 0 ? (
          <Distribution bars={column.distribution} labelled={column.type === "text" || column.type === "boolean"} />
        ) : (
          <p className="text-sm text-muted-foreground">No values</p>
        )}
      </div>
      {range && <p className="text-xs text-muted-foreground">{range}</p>}

      <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-3 text-sm">
        <Stat label="Missing" value={column.missing} warn={column.missing > 0} />
        <Stat label="Unique" value={column.unique} />
        <Stat label="Outliers" value={column.outliers} warn={column.outliers > 0} />
      </dl>
      {/* Completeness bar: how much of the column is filled in. */}
      <div className="h-1.5 rounded-full bg-amber-400/40" title={`${(100 - missingPercent).toFixed(1)}% filled in`}>
        <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${100 - missingPercent}%` }} />
      </div>
    </article>
  );
}
