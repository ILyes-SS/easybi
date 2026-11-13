// Shapes of the JSON returned by the Python engine (engine/pybi/profiling.py).

export type ColumnType = "number" | "date" | "boolean" | "text";
export type ColumnRole = "date" | "measure" | "category" | "identifier" | "text";

/** One bar of a column's small distribution chart. */
export type DistributionBar = { label: string; count: number };

export type ColumnProfile = {
  name: string;
  type: ColumnType;
  role: ColumnRole;
  missing: number;
  unique: number;
  outliers: number;
  stats: Record<string, number | string>;
  distribution: DistributionBar[];
  /** "values": one bar per value. "bins": number ranges. Otherwise the period of a date column ("month"...). */
  distributionKind: string;
};

/**
 * One preparation step, as stored in the database and sent to the engine.
 * `inputs` lists the steps it reads from (empty = the raw file), so a recipe
 * can later be drawn as a node pipeline.
 */
export type StepParams = Record<string, string | number | boolean | null>;
export type Step = { id: string; type: string; params: StepParams; inputs: string[] };

/** What a step did when the engine ran it. */
export type StepLogEntry = { id: string; label: string; rowsBefore: number; rowsAfter: number };

/** A fix proposed by the engine: a button label and the step it would add. */
export type Fix = { label: string; step: Pick<Step, "type" | "params"> };

/** A quality problem, with its one-click fixes (the first is the recommended one). */
export type Issue = {
  kind: "duplicates" | "missing" | "outliers" | "empty_column" | "constant";
  column: string | null;
  count: number;
  message: string;
  fixes: Fix[];
};

export type CellValue = string | number | boolean | null;

export type QualityReport = {
  options: Record<string, string>;
  stepLog: StepLogEntry[];
  rows: number;
  columnCount: number;
  duplicateRows: number;
  missingCells: number;
  missingPercent: number;
  columns: ColumnProfile[];
  issues: Issue[];
  preview: Record<string, CellValue>[];
};
