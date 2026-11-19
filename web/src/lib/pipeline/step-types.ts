import { Activity, ArrowDownUp, Calculator, CalendarClock, Columns3, CopyMinus, Database, FileUp, Funnel, Group, type LucideIcon, Merge, PaintBucket, PencilLine, Replace, TableProperties, Type } from "lucide-react";
import type { StepParams } from "@/lib/engine/types";

type Value = StepParams[string];

/** One setting of a step, drawn as a form control in the node panel. */
export type Field = {
  /** Parameter name, as the engine function expects it (engine/pybi/steps.py). */
  name: string;
  label: string;
  /**
   * "column": a column of the incoming data. "choice": one of `options`.
   * "text": typed freely. "code": several lines of text (a SQL query).
   * "source": another table to merge with; it fills the `dataset` and `step` settings.
   * "columns": an ordered list of columns of the incoming data.
   * "edits": the changes made by hand on the output table (`TableEdit`), listed to be removed.
   */
  kind: "column" | "choice" | "text" | "code" | "source" | "columns" | "edits";
  options?: { value: Value; label: string }[];
  /** For "column" and "columns": only offer columns of this type (it may depend on the other settings). */
  only?: "number" | "date" | ((params: StepParams) => "number" | "date" | undefined);
  /** For "column": the field may be left empty. For "columns": the list may be empty. */
  optional?: boolean;
  /** Shown under the field. */
  hint?: string;
  /** Hide the field when it does not apply to the other settings. */
  showIf?: (params: StepParams) => boolean;
  /** For `ALSO_COLUMNS`: offer to do it again on the step's own column (another value to replace in it). */
  again?: boolean;
};

/** `color`: the colour of its icon (a Tailwind class), so the kinds of step are told apart at a glance. */
export type StepType = { label: string; description: string; icon: LucideIcon; color: string; fields: Field[] };

const column: Field = { name: "column", label: "Column", kind: "column" };

/**
 * The setting that runs a step on more columns than its `column`, each with its own settings (engine: `run_step`):
 * [{column, ...settings}]. The node panel shows it in a section of its own (`MoreColumns`).
 */
export const ALSO_COLUMNS = "also_columns";
/** "Apply to more columns", for a step that works on one column. */
const alsoOn = (more: Partial<Field> = {}): Field => ({
  name: ALSO_COLUMNS, label: "Apply to more columns", kind: "columns", optional: true, hint: "Each one has its own settings. They start as a copy of the ones above.", ...more,
});

/** The extra columns of a step, each with its settings. Older steps listed only names: those had the step's settings. */
export function moreColumns(params: StepParams): StepParams[] {
  const { [ALSO_COLUMNS]: entries, ...settings } = params;
  return (Array.isArray(entries) ? entries : []).map((entry) => (typeof entry === "string" ? { ...settings, column: entry } : entry));
}

/** One change made by hand on a table preview (engine: `edit_table`). `row`: a position in the table as the edits before it left it. */
export type TableEdit =
  | { action: "set_cell"; row: number; column: string; value: string }
  | { action: "delete_row" | "add_row"; row: number }
  | { action: "delete_column"; column: string }
  | { action: "add_column"; column: string; value: string };

/** The kind of step that holds the edits made on a table preview. */
export const EDIT_TABLE = "edit_table";

/** An edit in a sentence, for the list of a step's edits. */
export function describeEdit(edit: TableEdit): string {
  switch (edit.action) {
    case "set_cell":
      return `Row ${edit.row + 1}, "${edit.column}": ${edit.value === "" ? "emptied" : `set to "${edit.value}"`}`;
    case "delete_row":
      return `Row ${edit.row + 1} removed`;
    case "add_row":
      return `Empty row added at row ${edit.row + 1}`;
    case "delete_column":
      return `Column "${edit.column}" removed`;
    case "add_column":
      return `Column "${edit.column}" added${edit.value ? ` with "${edit.value}"` : ""}`;
  }
}

/** The operations of "compute_column" that take the columns in order, or one column and a fixed number. */
const ARITHMETIC = ["add", "subtract", "multiply", "divide"];

/** The columns a "compute_column" step reads. Older steps named them `left` and `right`. */
export function pickedColumns(params: StepParams): string[] {
  if (Array.isArray(params.columns)) return params.columns.filter((name) => typeof name === "string");
  return [params.left, params.right].filter((name): name is string => typeof name === "string" && name !== "");
}

/**
 * The step types offered in the interface, each with its icon and its form.
 * To add one: write its function in engine/pybi/steps.py, then describe it here.
 */
export const STEP_TYPES: Record<string, StepType> = {
  // Its file is uploaded in its panel (see `FileUpload` in node-panel.tsx), so it has no form fields.
  file: {
    label: "Upload a file",
    description: "Another data file (CSV, Excel, JSON or SQL), to merge with the others or to work on by itself.",
    icon: FileUp,
    color: "text-foreground",
    fields: [],
  },
  drop_duplicates: { label: "Remove duplicate rows", description: "Keep one copy of rows that are exactly identical.", icon: CopyMinus, color: "text-indigo-500", fields: [] },
  fill_missing: {
    label: "Fill missing values",
    description: "Decide what to put in the empty cells of a column.",
    icon: PaintBucket,
    color: "text-amber-500",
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
      alsoOn(),
    ],
  },
  handle_outliers: {
    label: "Handle unusual values",
    description: "Deal with numbers far above or below the rest.",
    icon: Activity,
    color: "text-rose-500",
    fields: [
      { ...column, only: "number" },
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
      alsoOn(),
    ],
  },
  filter_rows: {
    label: "Keep some rows",
    description: "Keep only the rows that pass a test.",
    icon: Funnel,
    color: "text-emerald-500",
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
      alsoOn({ label: "More tests", hint: "A row is kept when it passes every test: on other columns, or on the same one (between two values).", again: true }),
    ],
  },
  rename_column: {
    label: "Rename a column",
    description: "Give a column a clearer name.",
    icon: PencilLine,
    color: "text-slate-400",
    fields: [column, { name: "new_name", label: "New name", kind: "text" }],
  },
  replace_values: {
    label: "Replace a value",
    description: 'Replace one value by another, for example "paris" by "Paris".',
    icon: Replace,
    color: "text-orange-500",
    fields: [column, { name: "find", label: "Find", kind: "text" }, { name: "replace", label: "Replace with", kind: "text" }, alsoOn({ label: "More replacements", hint: "In other columns, or other values in the same column.", again: true })],
  },
  replace_if: {
    label: "Replace values on a condition",
    description: "Replace the cells that pass a test by a value or a calculation: ages under 18 by the average age, for example.",
    icon: Replace,
    color: "text-orange-500",
    fields: [
      { ...column, label: "Column to change" },
      { name: "where", label: "When the column", kind: "column", optional: true, hint: "Leave empty to test the column being changed." },
      {
        name: "operator",
        label: "Test",
        kind: "choice",
        options: [
          { value: "less", label: "is less than" },
          { value: "greater", label: "is greater than" },
          { value: "equals", label: "is" },
          { value: "not_equals", label: "is not" },
          { value: "contains", label: "contains" },
          { value: "is_empty", label: "is empty" },
        ],
      },
      { name: "value", label: "Value", kind: "text", showIf: (params) => params.operator !== "is_empty" },
      {
        name: "by",
        label: "Replace with",
        kind: "choice",
        options: [
          { value: "mean", label: "The average of the other rows" },
          { value: "median", label: "The median of the other rows" },
          { value: "mode", label: "The most frequent value of the other rows" },
          { value: "min", label: "The smallest value of the other rows" },
          { value: "max", label: "The largest value of the other rows" },
          { value: "constant", label: "A value I type" },
          { value: "empty", label: "Nothing (empty the cell)" },
        ],
      },
      { name: "new_value", label: "New value", kind: "text", showIf: (params) => params.by === "constant" },
    ],
  },
  [EDIT_TABLE]: {
    label: "Edit the table by hand",
    description: "Change a cell, remove or add rows and columns, right in the Output table of a node. Each change made there is kept in this step.",
    icon: TableProperties,
    color: "text-sky-500",
    fields: [{ name: "edits", label: "Changes, in order", kind: "edits", hint: "To add one, edit the Output table: click a cell, or use the menus of the rows and columns." }],
  },
  sort_rows: {
    label: "Sort rows",
    description: "Order the rows by a column.",
    icon: ArrowDownUp,
    color: "text-cyan-500",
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
      alsoOn({ label: "Then sort by", hint: "Orders the rows whose earlier columns are equal: by region, then by amount within each region." }),
    ],
  },
  drop_column: { label: "Remove a column", description: "Delete a column you do not need.", icon: Columns3, color: "text-red-500", fields: [column, alsoOn()] },
  change_type: {
    label: "Fix a column's format",
    description: "Read a column as numbers, dates or text when the import got it wrong.",
    icon: Type,
    color: "text-lime-500",
    fields: [
      column,
      {
        name: "to",
        label: "Read it as",
        kind: "choice",
        options: [
          { value: "number", label: "Numbers" },
          { value: "date", label: "Dates" },
          { value: "text", label: "Text" },
        ],
      },
      alsoOn(),
    ],
  },
  compute_column: {
    label: "Compute a new column",
    description: "A new column from other columns: revenue minus cost, the average of three grades, first and last name joined...",
    icon: Calculator,
    color: "text-yellow-500",
    fields: [
      { name: "new_name", label: "Name of the new column", kind: "text" },
      {
        name: "operator",
        label: "Operation",
        kind: "choice",
        options: [
          { value: "add", label: "Add them (+)" },
          { value: "subtract", label: "Subtract them, in order (−)" },
          { value: "multiply", label: "Multiply them (×)" },
          { value: "divide", label: "Divide them, in order (÷)" },
          { value: "average", label: "Average" },
          { value: "min", label: "Smallest value" },
          { value: "max", label: "Largest value" },
          { value: "concat", label: "Join them as text" },
        ],
      },
      { name: "columns", label: "Of the columns", kind: "columns", only: (params) => (params.operator === "concat" ? undefined : "number") },
      { name: "value", label: "With a fixed number", kind: "text", hint: "Used when only one column is chosen.", showIf: (params) => ARITHMETIC.includes(String(params.operator)) && pickedColumns(params).length < 2 },
      { name: "separator", label: "Put between them", kind: "text", hint: "Leave empty for a space.", showIf: (params) => params.operator === "concat" },
    ],
  },
  date_part: {
    label: "Extract part of a date",
    description: "A new column with the year, the month or the weekday of a date.",
    icon: CalendarClock,
    color: "text-teal-500",
    fields: [
      { ...column, only: "date" },
      {
        name: "part",
        label: "Keep its",
        kind: "choice",
        options: [
          { value: "year", label: "Year" },
          { value: "quarter", label: "Quarter" },
          { value: "month", label: "Month (number)" },
          { value: "month_name", label: "Month (name)" },
          { value: "weekday", label: "Day of the week" },
          { value: "day", label: "Day of the month" },
          { value: "hour", label: "Hour" },
        ],
      },
      alsoOn(),
    ],
  },
  bin_numbers: {
    label: "Group numbers into ranges",
    description: "A new category column: low, medium, high... with the same number of rows in each.",
    icon: Group,
    color: "text-pink-500",
    fields: [
      { ...column, only: "number" },
      { name: "bins", label: "Number of groups", kind: "choice", options: [2, 3, 4, 5, 10].map((value) => ({ value, label: String(value) })) },
      alsoOn(),
    ],
  },
  merge: {
    label: "Merge with other data",
    description: "Combine this table with another dataset, or with another branch of this pipeline.",
    icon: Merge,
    color: "text-fuchsia-500",
    fields: [
      { name: "source", label: "Merge with", kind: "source", hint: "Or drag a link from a step to the lower dot of this node." },
      {
        name: "how",
        label: "How",
        kind: "choice",
        options: [
          { value: "join", label: "Add its columns (match rows on a key)" },
          { value: "append", label: "Add its rows underneath" },
        ],
      },
      { name: "on", label: "Key column in this data", kind: "column", showIf: (params) => params.how === "join" },
      { name: "right_on", label: "Key column in the other data", kind: "text", hint: "Leave empty if it has the same name.", showIf: (params) => params.how === "join" },
      {
        name: "relation",
        label: "How the rows relate",
        kind: "choice",
        options: [
          { value: "many_to_one", label: "Many to one: several rows here share one row there" },
          { value: "one_to_one", label: "One to one: each key once on each side" },
          { value: "one_to_many", label: "One to many: one row here, several there" },
          { value: "many_to_many", label: "Many to many: keys repeated on both sides" },
        ],
        hint: "Checked on the data: the step says so if the keys do not fit.",
        showIf: (params) => params.how === "join",
      },
      {
        name: "kind",
        label: "Rows to keep",
        kind: "choice",
        options: [
          { value: "left", label: "All the rows of this data" },
          { value: "inner", label: "Only the rows found in both" },
          { value: "right", label: "All the rows of the other data" },
          { value: "outer", label: "All the rows of both" },
        ],
        showIf: (params) => params.how === "join",
      },
    ],
  },
  sql_query: {
    label: "SQL query",
    description: "Reshape the data with a SELECT. The incoming table is called data.",
    icon: Database,
    color: "text-blue-500",
    fields: [{ name: "query", label: "Query", kind: "code", hint: 'Example: SELECT "Région", SUM(Quantité) AS total FROM data GROUP BY 1' }],
  },
};

/** The settings a step starts with: the first option of each choice. The rest is filled in by the user. */
export function defaultParams(type: string): StepParams {
  const params: StepParams = {};
  for (const field of STEP_TYPES[type]?.fields ?? []) if (field.options) params[field.name] = field.options[0].value;
  return params;
}

/** The settings of a saved step as its form shows them: defaults first, and older settings in today's shape. */
export function savedParams(type: string, params: StepParams): StepParams {
  const full = { ...defaultParams(type), ...params };
  if (Array.isArray(params[ALSO_COLUMNS])) full[ALSO_COLUMNS] = moreColumns(full);
  if (type === "compute_column" && !Array.isArray(params.columns)) {
    full.columns = pickedColumns(params);
    delete full.left;
    delete full.right;
  }
  return full;
}

/** Keep only the settings that are shown and filled in: that is what gets saved. */
export function cleanParams(type: string, params: StepParams): StepParams {
  const kept: StepParams = {};
  for (const field of STEP_TYPES[type]?.fields ?? []) {
    // A "source" field is stored as two settings: which dataset, and which of its steps.
    if (field.name === ALSO_COLUMNS) {
      // Each extra column is cleaned like the step itself; one without its column is dropped.
      const entries = moreColumns(params).map((entry) => cleanParams(type, { ...entry, [ALSO_COLUMNS]: [] })).filter((entry) => entry.column);
      if (entries.length > 0) kept[ALSO_COLUMNS] = entries;
      continue;
    }
    for (const name of field.kind === "source" ? ["dataset", "step"] : [field.name]) {
      // A list keeps its filled entries only.
      const value = Array.isArray(params[name]) ? (params[name] as string[]).filter(Boolean) : params[name];
      const filled = value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
      if ((field.showIf?.(params) ?? true) && filled) kept[name] = value;
    }
  }
  return kept;
}
