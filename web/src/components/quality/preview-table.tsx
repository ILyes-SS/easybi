"use client";

import { Columns3 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_META } from "@/lib/column-meta";
import type { CellValue, ColumnSummary } from "@/lib/engine/types";
import { formatCell, formatNumber } from "@/lib/format";

/**
 * The first rows of a table, as the engine understood them.
 * @param total how many rows the whole table has.
 * The "Columns" menu chooses which columns are shown. It only changes the view: the data keeps every column.
 * @param className sizing of the whole block; the table scrolls inside it (by default it is at most 30rem tall).
 * @param verticalHeaders write the column names upwards, so narrow columns fit more of them in a small space.
 */
export function PreviewTable({ columns: all, rows, total, className = "max-h-[30rem]", verticalHeaders = false }: { columns: ColumnSummary[]; rows: Record<string, CellValue>[]; total: number; className?: string; verticalHeaders?: boolean }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const columns = all.filter((column) => !hidden.includes(column.name));
  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`}>
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border bg-card">
        <Table>
          <TableHeader className="sticky top-0 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow>
              {columns.map((column) => {
                const Icon = ROLE_META[column.role].icon;
                return (
                  <TableHead key={column.name} className={`${column.type === "number" ? "text-right" : ""} ${verticalHeaders ? "!h-auto py-2 align-bottom" : ""}`} title={column.name}>
                    {verticalHeaders ? (
                      // Read from bottom to top; long names are cut, the full name is in the tooltip.
                      <span className="inline-flex max-h-36 items-center gap-1.5 overflow-hidden [writing-mode:vertical-rl] rotate-180">
                        <Icon className={`size-3.5 shrink-0 rotate-180 ${ROLE_META[column.role].color}`} />
                        <span className="truncate">{column.name}</span>
                      </span>
                    ) : (
                      <>
                        <Icon className={`mr-1.5 inline size-3.5 ${ROLE_META[column.role].color}`} />
                        {column.name}
                      </>
                    )}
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Showing the first {rows.length} of {formatNumber(total)} rows, {columns.length} of {all.length} columns.
        </p>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />}>
            <Columns3 />
            Columns
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-72 w-56">
            <DropdownMenuItem closeOnClick={false} onClick={() => setHidden(hidden.length ? [] : all.map((column) => column.name))}>
              {hidden.length ? "Show all" : "Hide all"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {all.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.name}
                closeOnClick={false} // stay open to tick several columns
                checked={!hidden.includes(column.name)}
                onCheckedChange={(checked) => setHidden(checked ? hidden.filter((name) => name !== column.name) : [...hidden, column.name])}
              >
                {column.name}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
