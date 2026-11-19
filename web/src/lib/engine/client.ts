import { UserError } from "@/lib/errors";
import type { DashboardData, Filter, Widget, WidgetDraft } from "@/lib/dashboard/types";
import type { ForecastRequest, ForecastResult, ModelReport, Prediction } from "@/lib/ml/types";
import type { PipelineRun, QualityReport, Step, StepChanges, TablePreview } from "./types";

const ENGINE_URL = process.env.ENGINE_URL ?? "http://localhost:8000";

/** Another table that a "merge" step combines with: its file, how to read and clean it, and the key the step names it by. */
export type OtherSource = { key: string; name: string; content: Uint8Array<ArrayBuffer>; fileName: string; options: object; steps: Step[] };

/**
 * Everything the engine needs to rebuild a prepared table: the file and how
 * to read and clean it, plus the other tables its merge steps read (`others`,
 * in dependency order).
 */
export type EngineInput = { content: Uint8Array<ArrayBuffer>; fileName: string; options?: object; steps?: Step[]; others?: OtherSource[] };

/**
 * Send a file and its recipe to one of the engine's routes.
 * @throws UserError with the engine's explanation when the file or a step is the problem.
 */
async function callEngine(path: string, input: EngineInput, extraFields: Record<string, string> = {}): Promise<Response> {
  const form = new FormData();
  form.append("file", new Blob([input.content]), input.fileName);
  form.append("options", JSON.stringify(input.options ?? {}));
  form.append("steps", JSON.stringify(input.steps ?? []));
  for (const other of input.others ?? []) form.append("others", new Blob([other.content]), other.fileName);
  form.append("others_meta", JSON.stringify((input.others ?? []).map(({ key, name, options, steps }) => ({ key, name, options, steps }))));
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

/**
 * Ask the engine to run a pipeline that may branch (`input.steps` is the whole
 * tree) and report how each step went. A failing step is part of the answer,
 * not an error. With `preview`, also describe what goes in and out of the last step.
 */
export async function runPipeline(input: EngineInput, preview = false, tables = false): Promise<PipelineRun> {
  return (await callEngine("/pipeline", input, { preview: String(preview), tables: String(tables) })).json();
}

/** The rows behind one bar of a column's chart in the quality report, or behind its outliers. */
export async function rowsOfBar(input: EngineInput, column: string, bar: { label: string } | { outliers: true }): Promise<TablePreview> {
  return (await callEngine("/rows", input, { column, ...("label" in bar ? { label: bar.label } : { outliers: "true" }) })).json();
}

/** The rows the last step of `input.steps` removed and edited. */
export async function stepChanges(input: EngineInput): Promise<StepChanges> {
  return (await callEngine("/changes", input)).json();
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

/** How a model is trained: the share of rows kept aside to check it, the parts "auto" compares on, and which random split. */
export type TrainSettings = { testSize?: number; folds?: number; seed?: number };

/** Ask the engine to train a model predicting `target` (`algorithm`: one kind of model, or "auto" for the best of all). Returns its report and the model file to store. */
export async function trainModel(input: EngineInput, target: string, features: string[] | null, algorithm = "auto", settings: TrainSettings = {}) {
  const fields = { test_size: settings.testSize, folds: settings.folds, seed: settings.seed };
  const given = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined).map(([name, value]) => [name, String(value)]));
  const response = await callEngine("/ml/train", input, { target, features: JSON.stringify(features), algorithm, ...given });
  const { model, ...report } = await response.json();
  // The engine keeps nothing: it sends the trained model back as base64 text.
  return { report: report as ModelReport, modelFile: new Uint8Array(Buffer.from(model, "base64")) };
}

/** Ask the engine what a stored model predicts for one set of values (the what-if simulator). */
export async function predictWithModel(modelFile: Uint8Array<ArrayBuffer>, inputs: object): Promise<Prediction> {
  const form = new FormData();
  form.append("model", new Blob([modelFile]), "model.joblib");
  form.append("inputs", JSON.stringify(inputs));
  let response: Response;
  try {
    response = await fetch(`${ENGINE_URL}/ml/predict`, { method: "POST", body: form });
  } catch {
    throw new UserError("The analysis engine is not running. Start it and try again.");
  }
  if (!response.ok) throw new Error(`Engine error ${response.status} on /ml/predict: ${await response.text()}`);
  return response.json();
}

/** Ask the engine to forecast the next periods of a measure. */
export async function forecastSeries(input: EngineInput, request: ForecastRequest): Promise<ForecastResult> {
  const fields: Record<string, string> = { date: request.date, value: request.value, agg: request.agg };
  if (request.horizon) fields.horizon = String(request.horizon);
  return (await callEngine("/forecast", input, fields)).json();
}
