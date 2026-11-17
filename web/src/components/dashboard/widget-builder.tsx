"use client";

import { ChartArea, ChartBar, ChartBarStacked, ChartCandlestick, ChartColumn, ChartColumnBig, ChartLine, ChartPie, ChartScatter, Filter, Grid3x3, LayoutPanelTop, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { autoTitle, categories, GROUPABLE, measures, NEEDS_GROUP, withChartType, xChoices } from "@/lib/dashboard/defaults";
import { COLOR_NAMES, SERIES_COLORS } from "@/lib/dashboard/palette";
import { AGGREGATION_LABELS, type Aggregation, type ChartType, type ColumnInfo, type DateUnit, type FilterChoice, KPI_LABELS, type KpiCalculation, type Widget, type WidgetData } from "@/lib/dashboard/types";
import { WidgetBody } from "./widget-card";

const CHART_TYPES: { type: ChartType; label: string; icon: LucideIcon; hint: string }[] = [
  { type: "bar", label: "Bar", icon: ChartColumn, hint: "Compare categories" },
  { type: "hbar", label: "Horizontal bar", icon: ChartBar, hint: "Compare categories with long names" },
  { type: "stacked", label: "Stacked bar", icon: ChartBarStacked, hint: "Totals, and what they are made of" },
  { type: "line", label: "Line", icon: ChartLine, hint: "Follow a trend over time" },
  { type: "area", label: "Area", icon: ChartArea, hint: "A trend, with volume" },
  { type: "pie", label: "Pie", icon: ChartPie, hint: "Shares of a whole" },
  { type: "treemap", label: "Treemap", icon: LayoutPanelTop, hint: "Shares of a whole, with many categories" },
  { type: "funnel", label: "Funnel", icon: Filter, hint: "Categories from biggest to smallest" },
  { type: "heatmap", label: "Heatmap", icon: Grid3x3, hint: "A value for every pair of two categories" },
  { type: "boxplot", label: "Box plot", icon: ChartCandlestick, hint: "How a number is spread in each category" },
  { type: "scatter", label: "Scatter", icon: ChartScatter, hint: "Relation between two numbers" },
  { type: "histogram", label: "Histogram", icon: ChartColumnBig, hint: "How one number is spread" },
];
const DATE_UNITS: DateUnit[] = ["auto", "day", "week", "month", "quarter", "year"];

/** A labelled dropdown. Native <select>: accessible and keyboard-friendly for free. */
function Choice(props: { label: string; value: string; onChange: (value: string) => void; options: [value: string, label: string][]; disabled?: boolean }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{props.label}</span>
      <select
        value={props.value}
        disabled={props.disabled}
        onChange={(event) => props.onChange(event.target.value)}
        className="h-8 rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30"
      >
        {props.options.map(([value, label]) => (
          <option key={value} value={value} className="bg-popover text-popover-foreground">
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Dialog to create or edit a chart or an indicator, with a live preview.
 * It edits a private copy (`draft`); nothing changes on the dashboard until "Save".
 */
export function WidgetBuilder(props: {
  dashboardId: string;
  columns: ColumnInfo[];
  /** The widget to edit (a fresh default one when adding). */
  initial: Widget;
  /** The values of the columns that have few of them, offered for a "share" indicator. */
  choices?: Record<string, FilterChoice>;
  isNew: boolean;
  onSave: (widget: Widget) => void;
  onClose: () => void;
}) {
  const { columns } = props;
  const [draft, setDraft] = useState(props.initial);
  // Until the user types a title, it follows the choices ("Sum of revenue by region").
  const [customTitle, setCustomTitle] = useState(props.initial.title !== autoTitle(props.initial));
  const [preview, setPreview] = useState<WidgetData>();

  const title = customTitle ? draft.title : autoTitle(draft);
  const columnOptions = (list: ColumnInfo[]): [string, string][] => list.map((column) => [column.name, column.name]);
  const aggregationOptions = Object.entries(AGGREGATION_LABELS) as [Aggregation, string][];

  // Recompute the preview when a choice changes. The title is left out of the
  // key because it does not change the numbers.
  const specKey = JSON.stringify({ ...draft, title: "" });
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/dashboards/${props.dashboardId}/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widgets: [JSON.parse(specKey)] }),
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((body) => setPreview(body.error ? { error: body.error } : Object.values<WidgetData>(body.results)[0]))
      .catch(() => {}); // aborted because a newer choice replaced this one
    return () => controller.abort();
  }, [specKey, props.dashboardId]);

  let fields: React.ReactNode;
  if (draft.kind === "kpi") {
    // Counting different values, or the share of a value, works on any column; the other calculations need numbers.
    const fitting = (agg: KpiCalculation) => (agg === "distinct" || agg === "share" ? columns : measures(columns));
    const offered = fitting(draft.agg);
    const known = props.choices?.[draft.column ?? ""];
    fields = (
      <>
        <Choice
          label="Calculation"
          value={draft.agg}
          options={Object.entries(KPI_LABELS)}
          onChange={(value) => {
            const agg = value as KpiCalculation;
            // The column chosen before stays if it fits; otherwise the first one that does.
            const fits = agg === "count" || fitting(agg).some((column) => column.name === draft.column);
            setDraft(fits ? { ...draft, agg } : { ...draft, agg, column: fitting(agg)[0]?.name ?? null, value: null });
          }}
        />
        <Choice label="Column" value={draft.column ?? ""} disabled={draft.agg === "count"} options={columnOptions(offered)} onChange={(column) => setDraft({ ...draft, column, value: null })} />
        {draft.agg === "share" &&
          (known && "values" in known ? (
            // A column with few values offers them; others take what is typed (a number, a date...).
            <Choice label="Value" value={draft.value ?? ""} options={[["", "Choose a value…"], ...known.values.map((value: string): [string, string] => [value, value])]} onChange={(value) => setDraft({ ...draft, value })} />
          ) : (
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">Value</span>
              <Input value={draft.value ?? ""} onChange={(event) => setDraft({ ...draft, value: event.target.value })} />
            </label>
          ))}
      </>
    );
  } else {
    const chart = draft;
    const xColumn = columns.find((column) => column.name === chart.x);
    const isPlain = !["scatter", "histogram", "boxplot"].includes(chart.chart); // charts that aggregate a value per label
    fields = (
      <>
        <div className="grid grid-cols-3 gap-2">
          {CHART_TYPES.map(({ type, label, icon: Icon, hint }) => (
            <button
              key={type}
              type="button"
              title={hint}
              aria-pressed={chart.chart === type}
              onClick={() => setDraft(withChartType(chart, type, columns))}
              className="flex flex-col items-center gap-1 rounded-lg border p-2 text-xs transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
            >
              <Icon className="size-5" />
              {label}
            </button>
          ))}
        </div>
        <Choice
          label={chart.chart === "histogram" ? "Column" : "Horizontal axis"}
          value={chart.x}
          options={columnOptions(xChoices(chart.chart, columns))}
          onChange={(x) => setDraft({ ...chart, x })}
        />
        {xColumn?.type === "date" && isPlain && (
          <Choice
            label="Group dates by"
            value={chart.dateUnit}
            options={DATE_UNITS.map((unit) => [unit, unit === "auto" ? "Automatic" : unit[0].toUpperCase() + unit.slice(1)])}
            onChange={(dateUnit) => setDraft({ ...chart, dateUnit: dateUnit as DateUnit })}
          />
        )}
        {isPlain && (
          <Choice label="Calculation" value={chart.agg} options={aggregationOptions} onChange={(agg) => setDraft({ ...chart, agg: agg as Aggregation })} />
        )}
        {chart.chart !== "histogram" && (
          <Choice
            label={chart.chart === "scatter" ? "Vertical axis" : "Values"}
            value={chart.y ?? ""}
            disabled={isPlain && chart.agg === "count"}
            options={columnOptions(measures(columns))}
            onChange={(y) => setDraft({ ...chart, y })}
          />
        )}
        {GROUPABLE.includes(chart.chart) && (
          <Choice
            label="Split by colour"
            value={chart.groupBy ?? ""}
            options={[...(NEEDS_GROUP.includes(chart.chart) ? [] : [["", "No split"] as [string, string]]), ...columnOptions(categories(columns).filter((column) => column.name !== chart.x))]}
            onChange={(groupBy) => setDraft({ ...chart, groupBy: groupBy || null })}
          />
        )}
        {!chart.groupBy && chart.chart !== "pie" && (
          <fieldset className="grid gap-1 text-sm">
            <legend className="mb-1 text-muted-foreground">Colour</legend>
            <div className="flex gap-2">
              {SERIES_COLORS.light.map((color, index) => (
                <button
                  key={color}
                  type="button"
                  aria-label={COLOR_NAMES[index]}
                  title={COLOR_NAMES[index]}
                  aria-pressed={chart.color === index}
                  onClick={() => setDraft({ ...chart, color: index })}
                  style={{ backgroundColor: color }}
                  className="size-6 rounded-full ring-offset-2 ring-offset-popover aria-pressed:ring-2 aria-pressed:ring-foreground"
                />
              ))}
            </div>
          </fieldset>
        )}
      </>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {props.isNew ? "Add" : "Edit"} {draft.kind === "kpi" ? "an indicator" : "a chart"}
          </DialogTitle>
          <DialogDescription>The preview updates as you choose. Nothing is saved until you click Save.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
          <div className="grid content-start gap-3">{fields}</div>
          <div className="grid content-start gap-3">
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">Title</span>
              <Input
                value={title}
                onChange={(event) => {
                  setCustomTitle(event.target.value !== "");
                  setDraft({ ...draft, title: event.target.value });
                }}
              />
            </label>
            <div className={`rounded-xl border bg-card p-4 ${draft.kind === "chart" ? "h-72" : ""}`}>
              <WidgetBody widget={{ ...draft, title }} data={preview} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose}>
            Cancel
          </Button>
          <Button disabled={!preview || "error" in preview} onClick={() => props.onSave({ ...draft, title })}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
