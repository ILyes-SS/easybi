import { formatNumber } from "@/lib/format";
import { placeNew } from "./layout";
import {
  AGGREGATION_LABELS,
  type ChartType,
  type ChartWidget,
  type ColumnInfo,
  type KpiWidget,
  type Widget,
  type WidgetDraft,
} from "./types";

/** Columns that can go on the x axis of a chart type: measures for scatter/histogram, labels or dates otherwise. */
export function xChoices(chart: ChartType, columns: ColumnInfo[]): ColumnInfo[] {
  if (chart === "scatter" || chart === "histogram") return measures(columns);
  const natural = columns.filter((column) => column.role === "category" || column.role === "date");
  return natural.length ? natural : columns;
}

/** Number columns worth aggregating (identifiers are numbers too, but their sum means nothing). */
export function measures(columns: ColumnInfo[]): ColumnInfo[] {
  return columns.filter((column) => column.type === "number" && column.role !== "identifier");
}

/** Columns that can split a chart into coloured series. */
export function categories(columns: ColumnInfo[]): ColumnInfo[] {
  return columns.filter((column) => column.role === "category");
}

/** Chart types where an optional "group by" makes sense. */
export const GROUPABLE: ChartType[] = ["bar", "hbar", "stacked", "line", "area", "heatmap", "scatter"];

/** Chart types that need a "group by": they are about two columns at once. */
export const NEEDS_GROUP: ChartType[] = ["stacked", "heatmap"];

/** The title a widget gets when the user has not typed one, e.g. "Sum of revenue by region". */
export function autoTitle(widget: Widget | WidgetDraft): string {
  if (widget.kind === "kpi") return kpiMeaning(widget, "Number of rows");
  if (widget.chart === "histogram") return `Distribution of ${widget.x}`;
  if (widget.chart === "scatter") return `${widget.y} vs ${widget.x}`;
  if (widget.chart === "boxplot") return `Spread of ${widget.y} by ${widget.x}`;
  const what = widget.agg === "count" ? "Number of rows" : `${AGGREGATION_LABELS[widget.agg]} of ${widget.y}`;
  return `${what} by ${widget.x}${widget.groupBy ? ` and ${widget.groupBy}` : ""}`;
}

/** What an indicator's number is, in words: "Sum of revenue", "Different values of region", "Share of rows where region is North". */
export function kpiMeaning(widget: Pick<KpiWidget, "agg" | "column" | "value">, rows = "number of rows"): string {
  if (widget.agg === "count") return rows;
  if (widget.agg === "distinct") return `Different values of ${widget.column}`;
  if (widget.agg === "share") return `Share of rows where ${widget.column} is ${widget.value ?? "…"}`;
  return `${AGGREGATION_LABELS[widget.agg]} of ${widget.column}`;
}

/** An indicator's number as shown: a percentage for a share, "–" when there is none. */
export function formatKpi(widget: Pick<KpiWidget, "agg">, value: number | null): string {
  if (value === null) return "–";
  return widget.agg === "share" ? `${formatNumber(value)}%` : formatNumber(value);
}

/** A sensible first chart for any dataset: the first measure by the first category (or, failing that, date). */
export function defaultChart(columns: ColumnInfo[], existing: Widget[]): ChartWidget {
  const y = measures(columns)[0]?.name ?? null;
  const widget: ChartWidget = {
    id: crypto.randomUUID(),
    kind: "chart",
    title: "",
    layout: placeNew(existing, "chart"),
    chart: "bar",
    x: (categories(columns)[0] ?? xChoices("bar", columns)[0])?.name ?? "",
    y,
    agg: y ? "sum" : "count",
    groupBy: null,
    dateUnit: "auto",
    color: 0,
  };
  return { ...widget, title: autoTitle(widget) };
}

/** A sensible first indicator: the total of the first measure, or the row count. */
export function defaultKpi(columns: ColumnInfo[], existing: Widget[]): KpiWidget {
  const column = measures(columns)[0]?.name ?? null;
  const widget: KpiWidget = {
    id: crypto.randomUUID(),
    kind: "kpi",
    title: "",
    layout: placeNew(existing, "kpi"),
    column,
    agg: column ? "sum" : "count",
  };
  return { ...widget, title: autoTitle(widget) };
}

/**
 * Keep a chart valid after its type changed: a scatter plot needs two number
 * columns, a pie cannot be grouped, a histogram only has an x column...
 */
export function withChartType(widget: ChartWidget, chart: ChartType, columns: ColumnInfo[]): ChartWidget {
  const allowedX = xChoices(chart, columns).map((column) => column.name);
  const next = { ...widget, chart, x: allowedX.includes(widget.x) ? widget.x : (allowedX[0] ?? "") };
  // Lines and areas are for trends, bars and pies for comparisons. When the
  // user crosses from one family to the other, the axis follows: to the date
  // column for a trend, back to a category for a comparison.
  const isTrend = (type: ChartType) => type === "line" || type === "area";
  const xIsDate = columns.find((column) => column.name === next.x)?.type === "date";
  const date = columns.find((column) => column.type === "date");
  const category = categories(columns)[0];
  if (isTrend(chart) && !isTrend(widget.chart) && date && !xIsDate) next.x = date.name;
  if (!isTrend(chart) && chart !== "scatter" && chart !== "histogram" && isTrend(widget.chart) && xIsDate && category) next.x = category.name;
  if (next.groupBy === next.x) next.groupBy = null; // a chart cannot be split by its own axis
  if (!GROUPABLE.includes(chart)) next.groupBy = null;
  // A stacked bar or a heatmap without a second column would be empty: take the first category that is free.
  if (NEEDS_GROUP.includes(chart) && !next.groupBy) next.groupBy = categories(columns).find((column) => column.name !== next.x)?.name ?? null;
  if (chart === "scatter" || chart === "boxplot") {
    next.agg = "sum"; // unused by these charts, but "count" would hide the y column
    next.y = widget.y && widget.y !== next.x ? widget.y : (measures(columns).find((column) => column.name !== next.x)?.name ?? null);
  }
  return next;
}

/** Turn drafts (from the engine's suggestions or a template) into full widgets: id, title and a place on the grid. */
export function fromDrafts(drafts: WidgetDraft[]): Widget[] {
  const widgets: Widget[] = [];
  for (const draft of drafts) {
    widgets.push({ ...draft, id: crypto.randomUUID(), title: autoTitle(draft), layout: placeNew(widgets, draft.kind) } as Widget);
  }
  return widgets;
}
