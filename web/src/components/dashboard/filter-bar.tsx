"use client";

import { ChevronDown, Filter as FilterIcon, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Filter, FilterChoice } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";

const inputClass = "h-7 w-32 rounded-md border border-input bg-transparent px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:bg-input/30";

/** One active filter: a checklist of values, or a "from – to" range, with a button to remove it. */
function FilterChip(props: { filter: Filter; choice: FilterChoice | undefined; onChange: (filter: Filter) => void; onRemove: () => void }) {
  const { filter, choice } = props;
  let control: React.ReactNode;
  if ("values" in filter) {
    const all = choice && "values" in choice ? choice.values : filter.values;
    const toggle = (value: string, checked: boolean) =>
      props.onChange({ column: filter.column, values: checked ? [...filter.values, value] : filter.values.filter((kept) => kept !== value) });
    control = (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="h-7 max-w-56 px-1.5" />}>
          <span className="truncate">{filter.values.length === 1 ? filter.values[0] : `${filter.values.length} of ${all.length}`}</span>
          <ChevronDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-72 w-auto">
          {all.map((value) => (
            <DropdownMenuCheckboxItem key={value} checked={filter.values.includes(value)} onCheckedChange={(checked) => toggle(value, checked)}>
              {value}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  } else {
    // Dates use the browser's date picker; numbers a plain number field.
    const type = typeof (choice && "min" in choice ? choice.min : filter.min) === "number" ? "number" : "date";
    const read = (text: string) => (text === "" ? undefined : type === "number" ? Number(text) : text);
    control = (
      <>
        {/* `key` resets the field when the value is changed from outside. Applied on blur, so typing does not reload on every key. */}
        <input type={type} aria-label={`${filter.column} from`} className={inputClass} key={`min-${filter.min}`} defaultValue={filter.min}
          onBlur={(event) => props.onChange({ ...filter, min: read(event.target.value) })} />
        <span className="text-muted-foreground">to</span>
        <input type={type} aria-label={`${filter.column} to`} className={inputClass} key={`max-${filter.max}`} defaultValue={filter.max}
          onBlur={(event) => props.onChange({ ...filter, max: read(event.target.value) })} />
      </>
    );
  }
  return (
    <div className="flex items-center gap-1 rounded-lg border bg-card py-0.5 pr-0.5 pl-2 text-sm">
      <span className="font-medium">{filter.column}</span>
      {control}
      <Button variant="ghost" size="icon-sm" aria-label={`Remove the filter on ${filter.column}`} onClick={props.onRemove}>
        <X />
      </Button>
    </div>
  );
}

/**
 * The dashboard-wide filters. They apply to every chart and indicator at
 * once, because the engine filters the rows before computing anything.
 */
export function FilterBar(props: {
  filters: Filter[];
  choices: Record<string, FilterChoice>;
  rows: number;
  totalRows: number;
  onChange: (filters: Filter[]) => void;
}) {
  const { filters, choices } = props;
  const available = Object.keys(choices).filter((column) => !filters.some((filter) => filter.column === column));

  function add(column: string) {
    const choice = choices[column];
    // A new filter starts wide open (all values, full range): the user then narrows it.
    props.onChange([...filters, "values" in choice ? { column, values: choice.values } : { column, min: choice.min, max: choice.max }]);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <FilterIcon className="size-4 text-muted-foreground" />
      {filters.map((filter, index) => (
        <FilterChip
          key={filter.column}
          filter={filter}
          choice={choices[filter.column]}
          onChange={(changed) => props.onChange(filters.map((existing, position) => (position === index ? changed : existing)))}
          onRemove={() => props.onChange(filters.filter((_, position) => position !== index))}
        />
      ))}
      {available.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
            <Plus />
            Add a filter
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-72 w-auto">
            {available.map((column) => (
              <DropdownMenuItem key={column} onClick={() => add(column)}>
                {column}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <p className="ml-auto text-sm text-muted-foreground tabular-nums">
        {filters.length > 0 ? `${formatNumber(props.rows)} of ${formatNumber(props.totalRows)} rows` : `${formatNumber(props.totalRows)} rows`}
      </p>
    </div>
  );
}
