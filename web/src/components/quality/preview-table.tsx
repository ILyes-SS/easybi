import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_META } from "@/lib/column-meta";
import type { CellValue, ColumnSummary } from "@/lib/engine/types";
import { formatCell, formatNumber } from "@/lib/format";

/**
 * The first rows of a table, as the engine understood them.
 * @param total how many rows the whole table has.
 * @param className sizing of the whole block; the table scrolls inside it (by default it is at most 30rem tall).
 */
export function PreviewTable({ columns, rows, total, className = "max-h-[30rem]" }: { columns: ColumnSummary[]; rows: Record<string, CellValue>[]; total: number; className?: string }) {
  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`}>
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border bg-card">
        <Table>
          <TableHeader className="sticky top-0 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow>
              {columns.map((column) => {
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
            {rows.map((row, index) => (
              <TableRow key={index}>
                {columns.map((column) => {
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
        Showing the first {rows.length} of {formatNumber(total)} rows, {columns.length} columns.
      </p>
    </div>
  );
}
