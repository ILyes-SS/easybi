// Shapes of the JSON returned by the Python engine (engine/pybi/profiling.py).

export type ColumnType = "number" | "date" | "boolean" | "text";
export type ColumnRole = "date" | "measure" | "category" | "identifier" | "text";

/** One bar of a column's small distribution chart. */
export type DistributionBar = { label: string; count: number };

export type ColumnProfile = {
  name: string;
  type: ColumnType;
  role: ColumnRole;
  /** Numbers only: they are all whole numbers (2, 15), even when stored as 2.0 because of an empty cell. */
  whole?: boolean;
  missing: number;
  unique: number;
  outliers: number;
  stats: Record<string, number | string>;
  distribution: DistributionBar[];
  /** "values": one bar per value. "bins": number ranges. Otherwise the period of a date column ("month"...). */
  distributionKind: string;
  /** Number columns: the box plot, which shows the outliers the bars gather into their first and last bar. */
  box?: BoxPlot;
};

/** The box holds the middle half of the values, the whiskers go from `low` to `high`, the outliers are dots beyond. */
export type BoxPlot = { q1: number; median: number; q3: number; low: number; high: number; outliers: number[] };

/**
 * One preparation step, as stored in the database and sent to the engine.
 * `inputs` holds the id of the step it reads from (empty = the raw file):
 * that is what links the nodes of the pipeline (see src/lib/pipeline/steps.ts).
 */
// A list of settings is `also_columns`: the extra columns of a step, each with its own settings (engine: `run_step`).
export type StepParams = { [name: string]: string | number | boolean | null | string[] | StepParams[] };
export type Step = { id: string; type: string; params: StepParams; inputs: string[] };

/** What a step did when the engine ran it. */
export type StepLogEntry = { id: string; label: string; rowsBefore: number; rowsAfter: number };

/** A fix proposed by the engine: a button label and the step it would add. */
export type Fix = { label: string; step: Pick<Step, "type" | "params"> };

/** A quality problem, with its one-click fixes (the first is the recommended one). */
export type Issue = {
  kind: "duplicates" | "missing" | "outliers" | "empty_column" | "constant" | "similar";
  column: string | null;
  count: number;
  message: string;
  fixes: Fix[];
  /** Left for the user to decide (values only spelled alike): "apply all" skips it. */
  check?: boolean;
};

export type CellValue = string | number | boolean | null;

/** The light description of a column: enough to offer it in a list. */
export type ColumnSummary = Pick<ColumnProfile, "name" | "type" | "role" | "whole">;

/** How one step went when the whole pipeline was run (engine/pybi/steps.py, `run_pipeline`). */
export type StepResult = {
  id: string;
  /** "error": this step failed. "skipped": it could not run because of an earlier step. */
  status: "ok" | "error" | "skipped";
  label: string | null;
  error: string | null;
  rowsBefore: number | null;
  rowsAfter: number | null;
  /** How many of the rows it kept had a value changed (a filled gap, a replaced value...). */
  rowsChanged: number | null;
  /** The columns coming out of the step, when it worked. */
  columns?: ColumnSummary[];
  /** Its first rows and its quality problems, when they were asked for (see `runPipeline`). */
  table?: TablePreview;
  issues?: Issue[];
};

/** The first rows of the table that flows between two nodes. */
export type TablePreview = { columns: ColumnSummary[]; rows: Record<string, CellValue>[]; rowCount: number };

/** What goes in and out of one node, with the quality issues of what comes out. */
export type NodePreview = { input: TablePreview | null; output: TablePreview | null; issues: Issue[] };

/** What a step did to the rows it received (null for steps that build new rows: merge, SQL, file). */
export type StepChanges = { removed: TablePreview | null; edited: { before: TablePreview; after: TablePreview } | null };

export type PipelineRun = { source: { rows: number; columns: ColumnSummary[]; table?: TablePreview; issues?: Issue[] }; steps: StepResult[]; preview: NodePreview | null };

export type QualityReport = {
  options: Record<string, string>;
  stepLog: StepLogEntry[];
  rows: number;
  columnCount: number;
  duplicateRows: number;
  missingCells: number;
  missingPercent: number;
  /** How many rows have at least one empty cell. */
  rowsWithMissing: number;
  columns: ColumnProfile[];
  issues: Issue[];
  preview: Record<string, CellValue>[];
};
