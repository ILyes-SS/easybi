import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_META } from "@/lib/column-meta";
import type { QualityReport } from "@/lib/engine/types";
import { formatCell, formatNumber } from "@/lib/format";

/** The first rows of the data, as the engine understood them. */
export function PreviewTable({ report }: { report: QualityReport }) {
  return (
    <div className="space-y-2">
      <div className="max-h-[28rem] overflow-auto rounded-xl border bg-card">
        <Table>
          <TableHeader className="sticky top-0 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow>
              {report.columns.map((column) => {
                const Icon = ROLE_META[column.role].icon;
                return (
                  <TableHead key={column.name} className={column.type === "number" ? "text-right" : ""}>
                    <Icon className={`mr-1.5 inline size-3.5 ${ROLE_META[column.role].color}`} />
                    {column.name}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.preview.map((row, index) => (
              <TableRow key={index}>
                {report.columns.map((column) => {
                  const value = row[column.name] ?? null;
                  return (
                    <TableCell key={column.name} className={column.type === "number" ? "text-right tabular-nums" : ""}>
                      {value === null ? <span className="text-muted-foreground/60 italic">empty</span> : formatCell(value, column)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Showing the first {report.preview.length} of {formatNumber(report.rows)} rows.
      </p>
    </div>
  );
}
