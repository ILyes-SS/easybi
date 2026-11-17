// A dashboard is a list of widgets. A widget is only a description ("bar chart
// of revenue by region"); the engine turns it into numbers (engine/pybi/charts.py).

export type Aggregation = "sum" | "mean" | "median" | "min" | "max" | "count";
export type ChartType = "bar" | "hbar" | "stacked" | "line" | "area" | "pie" | "treemap" | "funnel" | "heatmap" | "boxplot" | "scatter" | "histogram";
export type DateUnit = "auto" | "day" | "week" | "month" | "quarter" | "year";

/** Position and size of a widget on the dashboard's 12-column grid, in grid cells. */
export type GridBox = { x: number; y: number; w: number; h: number };

export type ChartWidget = {
  id: string;
  kind: "chart";
  title: string;
  layout: GridBox;
  chart: ChartType;
  /** Column on the horizontal axis (or the column whose spread a histogram shows). */
  x: string;
  /** Number column that is aggregated. Not needed when counting rows. */
  y: string | null;
  agg: Aggregation;
  /** Optional column that splits the chart into one coloured series per value. */
  groupBy: string | null;
  /** How dates on the x axis are grouped. */
  dateUnit: DateUnit;
  /** Palette slot (0-7) used when the chart has a single series. */
  color: number;
};

/**
 * What an indicator computes: an aggregation of a number column, or on any column the number
 * of different values ("distinct"), or the percentage of rows where it holds `value` ("share").
 */
export type KpiCalculation = Aggregation | "distinct" | "share";

export type KpiWidget = {
  id: string;
  kind: "kpi";
  title: string;
  layout: GridBox;
  /** The column it is about; null when counting rows. */
  column: string | null;
  agg: KpiCalculation;
  /** For "share": the value whose share of the rows is shown. */
  value?: string | null;
};

export type Widget = ChartWidget | KpiWidget;

/** A dashboard-wide filter: keep listed values, or keep a range. */
export type Filter = { column: string; values: string[] } | { column: string; min?: string | number; max?: string | number };

/**
 * Numbers of a chart. Scatter series hold [x, y] pairs; the others one value per x label.
 * A box plot has no series: `boxes` holds [lowest, first quarter, median, third quarter, highest] per x label.
 */
export type ChartData = {
  x?: string[];
  xIsDate?: boolean;
  series?: { name: string; data: (number | null)[] | [number, number][] }[];
  boxes?: number[][];
};
export type KpiData = { value: number | null };
/** What the engine returns for one widget; `error` explains why it could not be computed. */
export type WidgetData = ChartData | KpiData | { error: string };

/** What a column offers as a filter: a list of values to tick, or a range. */
export type FilterChoice = { values: string[] } | { min: number | string; max: number | string };

export type DashboardData = {
  /** Rows left after the filters, out of `totalRows`. */
  rows: number;
  totalRows: number;
  results: Record<string, WidgetData>;
  filterChoices: Record<string, FilterChoice>;
};

/** A widget as proposed by the engine or a template: no id, title or position yet. */
export type WidgetDraft = Omit<ChartWidget, "id" | "title" | "layout"> | Omit<KpiWidget, "id" | "title" | "layout">;

/** The columns of the prepared dataset, as stored with it. */
export type ColumnInfo = { name: string; type: "number" | "date" | "boolean" | "text"; role: string };

export const AGGREGATION_LABELS: Record<Aggregation, string> = {
  sum: "Sum",
  mean: "Average",
  median: "Median",
  min: "Lowest",
  max: "Highest",
  count: "Number of rows",
};

export const KPI_LABELS: Record<KpiCalculation, string> = {
  ...AGGREGATION_LABELS,
  distinct: "Number of different values",
  share: "Percentage of rows equal to a value",
};
