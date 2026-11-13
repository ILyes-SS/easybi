import type { CellValue, ColumnProfile } from "@/lib/engine/types";

// A fixed locale, so the server and the browser always render the same text.
const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** 1234567.891 -> "1,234,567.89" */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** 77419 -> "76 KB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The engine sends dates as "2024-01-31T00:00:00.000"; show "2024-01-31" (plus the time if any). */
export function formatDate(iso: string): string {
  const [day, time = ""] = iso.split("T");
  return time.startsWith("00:00:00") || !time ? day : `${day} ${time.slice(0, 5)}`;
}

/** Text shown in a table cell for any value of the given column. */
export function formatCell(value: CellValue, column: Pick<ColumnProfile, "type" | "role">): string {
  if (value === null) return "";
  // An identifier such as 1001 is a label, not a quantity: no "1,001".
  if (typeof value === "number" && column.role !== "identifier") return formatNumber(value);
  if (column.type === "date") return formatDate(String(value));
  return String(value);
}
