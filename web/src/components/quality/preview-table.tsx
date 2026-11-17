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
 * @param transposed one line per column, its name in the first column and one column per row:
 * a narrow panel then shows every column of the data at a glance.
 */
export function PreviewTable({ columns: all, rows, total, className = "max-h-[30rem]", transposed = false }: { columns: ColumnSummary[]; rows: Record<string, CellValue>[]; total: number; className?: string; transposed?: boolean }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const columns = all.filter((column) => !hidden.includes(column.name));
  const name = (column: ColumnSummary) => {
    const Icon = ROLE_META[column.role].icon;
    return (
      <>
        <Icon className={`mr-1.5 inline size-3.5 ${ROLE_META[column.role].color}`} />
        {column.name}
        {column.whole !== undefined && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{column.whole ? "whole" : "decimal"}</span>}
      </>
    );
  };
  const cell = (row: Record<string, CellValue>, column: ColumnSummary) => {
    const value = row[column.name] ?? null;
    return value === null ? <span className="text-muted-foreground/60 italic">empty</span> : formatCell(value, column);
  };
  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`}>
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border bg-card">
        {transposed ? (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
              <TableRow>
                <TableHead className="sticky left-0 bg-card text-muted-foreground">Column</TableHead>
                {rows.map((_, index) => (
                  <TableHead key={index} className="text-xs font-normal text-muted-foreground">
                    Row {index + 1}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {columns.map((column) => (
                <TableRow key={column.name}>
                  {/* The name stays in sight while the rows scroll sideways. */}
                  <TableHead className="sticky left-0 max-w-48 truncate bg-card shadow-[1px_0_0_var(--border)]" title={column.name}>
                    {name(column)}
                  </TableHead>
                  {rows.map((row, index) => (
                    <TableCell key={index} className={column.type === "number" ? "tabular-nums" : ""}>
                      {cell(row, column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 bg-card shadow-[0_1px_0_var(--border)]">
              <TableRow>
                {columns.map((column) => (
                  <TableHead key={column.name}>
                    {name(column)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={index}>
                  {columns.map((column) => (
                    <TableCell key={column.name} className={column.type === "number" ? "tabular-nums" : ""}>
                      {cell(row, column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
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
