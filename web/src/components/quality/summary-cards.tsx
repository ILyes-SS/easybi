import { CircleDashed, Columns3, Copy, type LucideIcon, Rows3 } from "lucide-react";
import type { QualityReport } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";

function SummaryCard(props: { icon: LucideIcon; label: string; value: string; hint: string; warn?: boolean }) {
  const Icon = props.icon;
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className={`size-4 ${props.warn ? "text-amber-500" : ""}`} />
        {props.label}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{props.value}</p>
      <p className="text-xs text-muted-foreground">{props.hint}</p>
    </div>
  );
}

/** The four headline numbers of a quality report. */
export function SummaryCards({ report }: { report: QualityReport }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <SummaryCard icon={Rows3} label="Rows" value={formatNumber(report.rows)} hint="records in this data" />
      <SummaryCard icon={Columns3} label="Columns" value={String(report.columnCount)} hint="fields per record" />
      <SummaryCard
        icon={CircleDashed}
        label="Missing values"
        value={`${report.missingPercent}%`}
        hint={`${formatNumber(report.missingCells)} empty cells, in ${formatNumber(report.rowsWithMissing)} of ${formatNumber(report.rows)} rows`}
        warn={report.missingCells > 0}
      />
      <SummaryCard
        icon={Copy}
        label="Duplicate rows"
        value={formatNumber(report.duplicateRows)}
        hint="exact copies of another row"
        warn={report.duplicateRows > 0}
      />
    </div>
  );
}
