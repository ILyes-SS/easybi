import type { Aggregation, DateUnit, WidgetDraft } from "@/lib/dashboard/types";
import type { Step } from "@/lib/engine/types";

/**
 * A template is a ready-made example for a common use case: a sample file,
 * the steps that clean it and a dashboard built on it. Starting from one
 * shows what the app can do in one click, and the result is an ordinary
 * dataset and dashboard that can be edited or replayed on the user's own file.
 */
export type Template = {
  id: string;
  name: string;
  description: string;
  /** Sample file in the repository's datasets/ folder. */
  file: string;
  steps: Pick<Step, "type" | "params">[];
  widgets: WidgetDraft[];
};

// Shorthands that keep the lists below readable.
const fill = (column: string, method: string, value?: string): Pick<Step, "type" | "params"> => ({
  type: "fill_missing",
  params: value === undefined ? { column, method } : { column, method, value },
});
const cap = (column: string): Pick<Step, "type" | "params"> => ({ type: "handle_outliers", params: { column, method: "cap", factor: 1.5 } });
const kpi = (column: string | null, agg: WidgetDraft["agg"]): WidgetDraft => ({ kind: "kpi", column, agg });
const chart = (
  type: "bar" | "line" | "area" | "pie" | "scatter" | "histogram",
  x: string,
  y: string | null,
  agg: Aggregation,
  groupBy: string | null = null,
  color = 0,
  dateUnit: DateUnit = "month",
): WidgetDraft => ({ kind: "chart", chart: type, x, y, agg, groupBy, dateUnit, color });

export const TEMPLATES: Template[] = [
  {
    id: "sales",
    name: "Sales performance",
    description: "Revenue over time, by region, category and channel.",
    file: "sales.csv",
    steps: [
      { type: "drop_duplicates", params: {} },
      fill("Région", "constant", "Unknown"),
      fill("Chiffre d'affaires", "median"),
      cap("Chiffre d'affaires"),
      fill("Satisfaction client", "median"),
    ],
    widgets: [
      kpi("Chiffre d'affaires", "sum"),
      kpi(null, "count"),
      kpi("Quantité", "sum"),
      kpi("Satisfaction client", "mean"),
      chart("area", "Date", "Chiffre d'affaires", "sum", "Catégorie"),
      chart("bar", "Région", "Chiffre d'affaires", "sum"),
      chart("pie", "Canal", "Chiffre d'affaires", "sum"),
      chart("bar", "Catégorie", "Remise (%)", "mean", null, 1),
    ],
  },
  {
    id: "students",
    name: "Student results",
    description: "Grades, pass rate and what goes with them: study time, absences, programme.",
    file: "students.xlsx",
    steps: [
      { type: "drop_duplicates", params: {} },
      fill("program", "constant", "Unknown"),
      cap("study_hours_per_week"),
      fill("absences", "median"),
      fill("previous_grade", "median"),
      fill("teacher_comment", "constant", "Not provided"),
    ],
    widgets: [
      kpi(null, "count"),
      kpi("final_grade", "mean"),
      kpi("study_hours_per_week", "mean"),
      kpi("absences", "mean"),
      chart("bar", "program", "final_grade", "mean", "result"),
      chart("pie", "result", null, "count"),
      chart("scatter", "study_hours_per_week", "final_grade", "sum", "result"),
      chart("histogram", "final_grade", null, "count", null, 6),
    ],
  },
  {
    id: "sensors",
    name: "Sensors and energy",
    description: "Power, temperature and vibration of machines, hour by hour.",
    file: "sensors.json",
    steps: [cap("temperature_c"), fill("vibration_mm_s", "median"), fill("power_kw", "median")],
    widgets: [
      kpi("power_kw", "mean"),
      kpi("temperature_c", "mean"),
      kpi("vibration_mm_s", "max"),
      kpi(null, "count"),
      chart("line", "timestamp", "power_kw", "mean", "machine", 0, "day"),
      chart("bar", "machine", "power_kw", "sum"),
      chart("scatter", "load_percent", "power_kw", "sum"),
      chart("pie", "status", null, "count"),
    ],
  },
];
