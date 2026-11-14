import { Activity, ArrowDownUp, Columns3, CopyMinus, Funnel, type LucideIcon, PaintBucket, PencilLine, Replace } from "lucide-react";
import type { StepParams } from "@/lib/engine/types";

type Value = StepParams[string];

/** One setting of a step, drawn as a form control in the node panel. */
export type Field = {
  /** Parameter name, as the engine function expects it (engine/pybi/steps.py). */
  name: string;
  label: string;
  /** "column": a column of the incoming data. "choice": one of `options`. "text": typed freely. */
  kind: "column" | "choice" | "text";
  options?: { value: Value; label: string }[];
  /** For "column": only offer number columns. */
  numbersOnly?: boolean;
  /** Hide the field when it does not apply to the other settings. */
  showIf?: (params: StepParams) => boolean;
};

export type StepType = { label: string; description: string; icon: LucideIcon; fields: Field[] };

const column: Field = { name: "column", label: "Column", kind: "column" };

/**
 * The step types offered in the interface, each with its icon and its form.
 * To add one: write its function in engine/pybi/steps.py, then describe it here.
 */
export const STEP_TYPES: Record<string, StepType> = {
  drop_duplicates: { label: "Remove duplicate rows", description: "Keep one copy of rows that are exactly identical.", icon: CopyMinus, fields: [] },
  fill_missing: {
    label: "Fill missing values",
    description: "Decide what to put in the empty cells of a column.",
    icon: PaintBucket,
    fields: [
      column,
      {
        name: "method",
        label: "Fill with",
        kind: "choice",
        options: [
          { value: "median", label: "The median (middle value)" },
          { value: "mean", label: "The average" },
          { value: "mode", label: "The most frequent value" },
          { value: "constant", label: "A value I type" },
          { value: "drop_rows", label: "Nothing: remove those rows" },
        ],
      },
      { name: "value", label: "Value", kind: "text", showIf: (params) => params.method === "constant" },
    ],
  },
  handle_outliers: {
    label: "Handle unusual values",
    description: "Deal with numbers far above or below the rest.",
    icon: Activity,
    fields: [
      { ...column, numbersOnly: true },
      {
        name: "method",
        label: "What to do",
        kind: "choice",
        options: [
          { value: "cap", label: "Pull them back to the normal range" },
          { value: "remove", label: "Remove those rows" },
        ],
      },
      {
        name: "factor",
        label: "Which values",
        kind: "choice",
        options: [
          { value: 1.5, label: "Every unusual value" },
          { value: 3, label: "Only the extreme ones" },
        ],
      },
    ],
  },
  filter_rows: {
    label: "Keep some rows",
    description: "Keep only the rows that pass a test.",
    icon: Funnel,
    fields: [
      column,
      {
        name: "operator",
        label: "Keep rows where it",
        kind: "choice",
        options: [
          { value: "equals", label: "is" },
          { value: "not_equals", label: "is not" },
          { value: "greater", label: "is greater than" },
          { value: "less", label: "is less than" },
          { value: "contains", label: "contains" },
          { value: "is_empty", label: "is empty" },
          { value: "is_not_empty", label: "is not empty" },
        ],
      },
      { name: "value", label: "Value", kind: "text", showIf: (params) => params.operator !== "is_empty" && params.operator !== "is_not_empty" },
    ],
  },
  rename_column: {
    label: "Rename a column",
    description: "Give a column a clearer name.",
    icon: PencilLine,
    fields: [column, { name: "new_name", label: "New name", kind: "text" }],
  },
  replace_values: {
    label: "Replace a value",
    description: 'Replace one value by another, for example "paris" by "Paris".',
    icon: Replace,
    fields: [column, { name: "find", label: "Find", kind: "text" }, { name: "replace", label: "Replace with", kind: "text" }],
  },
  sort_rows: {
    label: "Sort rows",
    description: "Order the rows by a column.",
    icon: ArrowDownUp,
    fields: [
      column,
      {
        name: "descending",
        label: "Order",
        kind: "choice",
        options: [
          { value: false, label: "Smallest first (A to Z)" },
          { value: true, label: "Largest first (Z to A)" },
        ],
      },
    ],
  },
  drop_column: { label: "Remove a column", description: "Delete a column you do not need.", icon: Columns3, fields: [column] },
};

/** The settings a step starts with: the first option of each choice. The rest is filled in by the user. */
export function defaultParams(type: string): StepParams {
  const params: StepParams = {};
  for (const field of STEP_TYPES[type]?.fields ?? []) if (field.options) params[field.name] = field.options[0].value;
  return params;
}

/** Keep only the settings that are shown and filled in: that is what gets saved. */
export function cleanParams(type: string, params: StepParams): StepParams {
  const kept: StepParams = {};
  for (const field of STEP_TYPES[type]?.fields ?? []) {
    const value = params[field.name];
    if ((field.showIf?.(params) ?? true) && value !== undefined && value !== null && value !== "") kept[field.name] = value;
  }
  return kept;
}
