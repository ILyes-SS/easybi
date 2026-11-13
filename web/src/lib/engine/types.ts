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

/** A quality problem, with the preparation step that would fix it. */
export type Issue = {
  kind: "duplicates" | "missing" | "outliers" | "empty_column" | "constant";
  column: string | null;
  count: number;
  fix: string;
  message: string;
};

export type CellValue = string | number | boolean | null;

export type QualityReport = {
  options: Record<string, string>;
  rows: number;
  columnCount: number;
  duplicateRows: number;
  missingCells: number;
  missingPercent: number;
  columns: ColumnProfile[];
  issues: Issue[];
  preview: Record<string, CellValue>[];
};
