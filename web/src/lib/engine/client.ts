import { UserError } from "@/lib/errors";
import type { DashboardData, Filter, Widget, WidgetDraft } from "@/lib/dashboard/types";
import type { QualityReport, Step } from "./types";

const ENGINE_URL = process.env.ENGINE_URL ?? "http://localhost:8000";

/** True if the Python engine answers. Used for the status badge in the header. */
export async function isEngineOnline(): Promise<boolean> {
  try {
    return (await fetch(`${ENGINE_URL}/health`)).ok;
  } catch {
    return false;
  }
}

/** Everything the engine needs to rebuild a prepared table: the file and how to read and clean it. */
export type EngineInput = { content: Uint8Array<ArrayBuffer>; fileName: string; options?: object; steps?: Step[] };

/**
 * Send a file and its recipe to one of the engine's routes.
 * @throws UserError with the engine's explanation when the file or a step is the problem.
 */
async function callEngine(path: string, input: EngineInput, extraFields: Record<string, string> = {}): Promise<Response> {
  const form = new FormData();
  form.append("file", new Blob([input.content]), input.fileName);
  form.append("options", JSON.stringify(input.options ?? {}));
  form.append("steps", JSON.stringify(input.steps ?? []));
  for (const [name, value] of Object.entries(extraFields)) form.append(name, value);

  let response: Response;
  try {
    response = await fetch(`${ENGINE_URL}${path}`, { method: "POST", body: form });
  } catch {
    throw new UserError("The analysis engine is not running. Start it and try again.");
  }
  if (response.status === 422) throw new UserError((await response.json()).detail);
  if (!response.ok) throw new Error(`Engine error ${response.status} on ${path}: ${await response.text()}`);
  return response;
}

/** Ask the engine to describe the prepared data (types, roles, quality, preview). */
export async function profileFile(input: EngineInput): Promise<QualityReport> {
  return (await callEngine("/profile", input)).json();
}

/** Ask the engine for the prepared data as a CSV or Excel file. */
export async function exportFile(input: EngineInput, format: "csv" | "xlsx"): Promise<ArrayBuffer> {
  return (await callEngine("/export", input, { format })).arrayBuffer();
}

/** Ask the engine for the numbers of every widget of a dashboard, after applying the filters. */
export async function dashboardData(input: EngineInput, widgets: Widget[], filters: Filter[]): Promise<DashboardData> {
  const fields = { widgets: JSON.stringify(widgets), filters: JSON.stringify(filters) };
  return (await callEngine("/dashboard-data", input, fields)).json();
}

/** Ask the engine to propose the widgets of a first dashboard for this data. */
export async function suggestWidgets(input: EngineInput): Promise<WidgetDraft[]> {
  return (await (await callEngine("/suggest", input)).json()).widgets;
}
