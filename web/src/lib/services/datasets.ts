import { listReportFiles } from "@/lib/db/automation";
import { createDataset, deleteDataset, findDataset, updateDataset } from "@/lib/db/datasets";
import { listModelsOfDataset } from "@/lib/db/models";
import { type EngineInput, type OtherSource, profileFile, runPipeline } from "@/lib/engine/client";
import type { ColumnSummary, QualityReport, Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { endOf, FILE, mergeKey, pathTo, SOURCE } from "@/lib/pipeline/steps";
import { deleteStoredFile, readStoredFile, saveFile } from "@/lib/storage";

export const ALLOWED_EXTENSIONS = ["csv", "tsv", "txt", "xlsx", "xls", "json", "sql"];
// ponytail: the file is re-sent to the engine on every analysis, so keep it
// small. Raise this once the engine caches files or reads from shared storage.
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

/**
 * Check an uploaded file and let the engine read it, then store it. The engine
 * reads it *before* it is saved, so an unreadable file leaves no trace.
 * @returns the stored file's key and the engine's report on it.
 */
export async function storeUpload(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    throw new UserError("This file type is not supported. Please use a CSV, Excel, JSON or SQL file.");
  }
  if (file.size > MAX_SIZE_BYTES) throw new UserError("This file is larger than the 50 MB limit.");
  if (file.size === 0) throw new UserError("This file is empty.");

  const content = new Uint8Array(await file.arrayBuffer());
  const report = await profileFile({ content, fileName: file.name });
  return { storageKey: await saveFile(content, extension), report };
}

/** Import an uploaded file as a new dataset (a workflow that starts with it). */
export async function importDataset(file: File) {
  const { storageKey, report } = await storeUpload(file);
  return createDataset({
    name: file.name.replace(/\.[^.]+$/, ""),
    fileName: file.name,
    storageKey,
    sizeBytes: file.size,
    ...summarize(report),
    importOptions: report.options,
  });
}

/**
 * Create an empty workflow: no file yet. Its canvas shows one node to upload
 * its first file into (see `replaceFile`); until then the engine is never called for it.
 */
export async function createWorkflow(name: string) {
  const clean = name.trim().slice(0, 100);
  if (!clean) throw new UserError("Please give the workflow a name.");
  return createDataset({ name: clean, fileName: "", storageKey: "", sizeBytes: 0, rowCount: 0, columns: [], importOptions: {} });
}

/** True when a workflow has received its first file. */
export const hasFile = (dataset: { storageKey: string }) => dataset.storageKey !== "";

/** The facts about the prepared data that are kept in the database (shown in lists without calling the engine). */
export function summarize(report: QualityReport) {
  return { rowCount: report.rows, columns: report.columns.map(({ name, type, role }) => ({ name, type, role })) };
}

/** Find a dataset or fail with a message for the user. */
export async function requireDataset(id: string) {
  const dataset = await findDataset(id);
  if (!dataset) throw new UserError("This dataset no longer exists.");
  return dataset;
}

/**
 * Collect the other tables that the "merge" steps among `steps` read, into
 * `found`. A merged table can itself contain merges: those are collected
 * first, so the engine can prepare the tables in the order of the list.
 * @param within the merges being resolved right now, to notice a table that needs itself.
 */
async function gatherOthers(steps: Step[], found: OtherSource[] = [], within: string[] = []): Promise<OtherSource[]> {
  for (const step of steps) {
    // A file node: its file goes along, read as it is.
    if (step.type === FILE && typeof step.params.file === "string" && typeof step.params.name === "string") {
      const key = `file:${step.params.file}`;
      if (!found.some((other) => other.key === key)) {
        found.push({ key, name: step.params.name, content: new Uint8Array(await readStoredFile(step.params.file)), fileName: step.params.name, options: {}, steps: [] });
      }
      continue;
    }
    const key = mergeKey(step.params);
    if (step.type !== "merge" || typeof step.params.dataset !== "string" || found.some((other) => other.key === key)) continue;
    if (within.includes(key)) throw new UserError("A merge step reads data that itself depends on this merge. Link it to a step that comes before.");
    const dataset = await findDataset(step.params.dataset);
    const path = dataset && pathTo(dataset.steps as Step[], typeof step.params.step === "string" && step.params.step ? step.params.step : endOf(dataset.steps as Step[]));
    if (!dataset || !hasFile(dataset) || !path) continue; // gone or empty: the engine reports "Choose the data to merge with" on that step
    await gatherOthers(path, found, [...within, key]);
    // Merging a file node: the merge is named after its file, not after the workflow.
    const last = path.at(-1);
    const name = last?.type === FILE && typeof last.params.name === "string" ? last.params.name : dataset.name;
    found.push({ key, name, content: new Uint8Array(await readStoredFile(dataset.storageKey)), fileName: dataset.fileName, options: dataset.importOptions as object, steps: path });
  }
  return found;
}

/**
 * Gather what the engine needs to rebuild a dataset's table as it comes out
 * of one step.
 * @param at id of that step ("source" for the raw file). By default, the end of the pipeline.
 */
export async function engineInput(dataset: Awaited<ReturnType<typeof requireDataset>>, at = endOf(dataset.steps as Step[])): Promise<EngineInput> {
  if (!hasFile(dataset)) throw new UserError("This workflow has no file yet. Open its canvas and upload one in its first node.");
  // The engine receives a straight list: the chain of steps leading to `at`.
  const steps = pathTo(dataset.steps as Step[], at);
  if (!steps) throw new UserError("This reads from a step that no longer exists. Open the pipeline and connect it to another step.");
  return {
    content: new Uint8Array(await readStoredFile(dataset.storageKey)),
    fileName: dataset.fileName,
    options: dataset.importOptions as object,
    steps,
    others: await gatherOthers(steps),
  };
}

/** Load a dataset with a fresh quality report of its data at one step (see `engineInput`), or null if it does not exist. */
export async function getDatasetReport(id: string, at?: string) {
  const dataset = await findDataset(id);
  if (!dataset) return null;
  const report = await profileFile(await engineInput(dataset, at));
  return { dataset, report };
}

/**
 * Run a dataset's whole pipeline (or `steps` in its place), branches included, and report how each step went.
 * With `tables`, the file and each step that worked also come with their first rows.
 */
export async function runDataset(dataset: Awaited<ReturnType<typeof requireDataset>>, steps = dataset.steps as Step[], tables = false) {
  return runPipeline({ ...(await engineInput(dataset, SOURCE)), steps, others: await gatherOthers(steps) }, false, tables);
}

/** What goes in and out of one node of a dataset's pipeline, and how its step went (null for the file). */
export async function previewNode(datasetId: string, at: string) {
  const dataset = await requireDataset(datasetId);
  const run = await runPipeline(await engineInput(dataset, at), true);
  return { ...run.preview!, result: run.steps.at(-1) ?? null };
}

/** The columns of a dataset's data at one step: what a chart or a model built there can use. */
export async function columnsAt(dataset: Awaited<ReturnType<typeof requireDataset>>, at: string): Promise<ColumnSummary[]> {
  const run = await runPipeline(await engineInput(dataset, at));
  const last = run.steps.at(-1);
  if (!last) return run.source.columns;
  if (!last.columns) throw new UserError(`A preparation step failed, so there is no data here. Open the pipeline to fix it. (${last.error})`);
  return last.columns;
}

/** File a dataset under a folder of the home page (null or an empty name: back to the top level). */
export async function moveToFolder(id: string, folder: string | null) {
  await requireDataset(id);
  await updateDataset(id, { folder: folder?.trim().slice(0, 60) || null });
}

/** Delete a dataset, everything built on it, and their stored files. */
export async function removeDataset(id: string) {
  const dataset = await requireDataset(id);
  // The database deletes dashboards, models and saved reports with the dataset; their files have to be removed here.
  const models = await listModelsOfDataset(id);
  const reports = await listReportFiles({ dashboard: { datasetId: id } });
  await deleteDataset(id);
  await Promise.all([...models.map((model) => model.storageKey), ...reports].map(deleteStoredFile));
  await deleteStoredFile(dataset.storageKey);
}
