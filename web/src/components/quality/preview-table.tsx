"use client";

import { Columns3, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_META } from "@/lib/column-meta";
import type { CellValue, ColumnSummary } from "@/lib/engine/types";
import { formatCell, formatNumber } from "@/lib/format";
import type { TableEdit } from "@/lib/pipeline/step-types";

/**
 * The first rows of a table, as the engine understood them.
 * @param total how many rows the whole table has.
 * The "Columns" menu chooses which columns are shown. It only changes the view: the data keeps every column.
 * @param className sizing of the whole block; the table scrolls inside it (by default it is at most 30rem tall).
 * @param transposed one line per column, its name in the first column and one column per row:
 * a narrow panel then shows every column of the data at a glance.
 * @param onEdit makes the table editable: a click on a cell changes it, the menus of the rows and
 * the columns remove or add them. Each change is handed over; the table itself shows the data it is given.
 */
export function PreviewTable({ columns: all, rows, total, className = "max-h-[30rem]", transposed = false, onEdit }: { columns: ColumnSummary[]; rows: Record<string, CellValue>[]; total: number; className?: string; transposed?: boolean; onEdit?: (edit: TableEdit) => void }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null); // "<row>:<column>" of the cell being typed in
  const [newColumn, setNewColumn] = useState<string | null>(null); // the name being typed for a new column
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
  const shown = (row: Record<string, CellValue>, column: ColumnSummary) => {
    const value = row[column.name] ?? null;
    return value === null ? <span className="text-muted-foreground/60 italic">empty</span> : formatCell(value, column);
  };
  const cell = (row: Record<string, CellValue>, index: number, column: ColumnSummary) => {
    if (!onEdit) return shown(row, column);
    const key = `${index}:${column.name}`;
    const before = String(row[column.name] ?? "");
    if (editing !== key) {
      return (
        <button type="button" className="-mx-1 w-full min-w-8 rounded px-1 text-left hover:bg-muted" title="Click to change" onClick={() => setEditing(key)}>
          {shown(row, column)}
        </button>
      );
    }
    const done = (value: string) => {
      setEditing(null);
      if (value !== before) onEdit({ action: "set_cell", row: index, column: column.name, value });
    };
    return (
      <Input
        autoFocus
        defaultValue={before}
        aria-label={`Row ${index + 1}, ${column.name}`}
        placeholder="empty"
        className="h-7 min-w-24"
        onBlur={(event) => done(event.target.value)}
        // Both end in a blur, which saves once: Escape first puts the value back, so nothing changed.
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.value = before;
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
      />
    );
  };
  const rowLabel = (index: number) =>
    onEdit ? (
      <DropdownMenu>
        <DropdownMenuTrigger render={<button type="button" className="rounded px-1 hover:bg-muted" aria-label={`Row ${index + 1}: change it`} />}>Row {index + 1}</DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={() => onEdit({ action: "add_row", row: index })}>Add an empty row above</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onEdit({ action: "add_row", row: index + 1 })}>Add an empty row below</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => onEdit({ action: "delete_row", row: index })}>
            Remove this row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : (
      `Row ${index + 1}`
    );
  const columnLabel = (column: ColumnSummary) =>
    onEdit ? (
      <DropdownMenu>
        <DropdownMenuTrigger render={<button type="button" className="rounded px-1 text-left hover:bg-muted" aria-label={`${column.name}: change it`} />}>{name(column)}</DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem variant="destructive" onClick={() => onEdit({ action: "delete_column", column: column.name })}>
            Remove this column
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : (
      name(column)
    );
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
                    {rowLabel(index)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {columns.map((column) => (
                <TableRow key={column.name}>
                  {/* The name stays in sight while the rows scroll sideways. */}
                  <TableHead className="sticky left-0 max-w-48 truncate bg-card shadow-[1px_0_0_var(--border)]" title={column.name}>
                    {columnLabel(column)}
                  </TableHead>
                  {rows.map((row, index) => (
                    <TableCell key={index} className={column.type === "number" ? "tabular-nums" : ""}>
                      {cell(row, index, column)}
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
                {onEdit && <TableHead className="text-xs font-normal text-muted-foreground" />}
                {columns.map((column) => (
                  <TableHead key={column.name}>
                    {columnLabel(column)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={index}>
                  {onEdit && <TableCell className="text-xs text-muted-foreground">{rowLabel(index)}</TableCell>}
                  {columns.map((column) => (
                    <TableCell key={column.name} className={column.type === "number" ? "tabular-nums" : ""}>
                      {cell(row, index, column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Showing the first {rows.length} of {formatNumber(total)} rows, {columns.length} of {all.length} columns.
        </p>
        {onEdit && rows.length === 0 && (
          <Button variant="ghost" size="xs" onClick={() => onEdit({ action: "add_row", row: 0 })}>
            <Plus />
            Row
          </Button>
        )}
        {onEdit &&
          (newColumn === null ? (
            <Button variant="ghost" size="xs" className="ml-auto" onClick={() => setNewColumn("")}>
              <Plus />
              Column
            </Button>
          ) : (
            <form
              className="ml-auto flex gap-1"
              onSubmit={(event) => {
                event.preventDefault();
                if (newColumn.trim()) onEdit({ action: "add_column", column: newColumn.trim(), value: "" });
                setNewColumn(null);
              }}
            >
              <Input autoFocus value={newColumn} onChange={(event) => setNewColumn(event.target.value)} onKeyDown={(event) => event.key === "Escape" && setNewColumn(null)} placeholder="Name of the new column" aria-label="Name of the new column" className="h-7 w-48" />
              <Button type="submit" size="xs" disabled={!newColumn.trim()}>
                Add
              </Button>
            </form>
          ))}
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
