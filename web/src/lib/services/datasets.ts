import { createDataset, deleteDataset, findDataset } from "@/lib/db/datasets";
import { listModelsOfDataset } from "@/lib/db/models";
import { type EngineInput, profileFile } from "@/lib/engine/client";
import type { QualityReport, Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { deleteStoredFile, readStoredFile, saveFile } from "@/lib/storage";

const ALLOWED_EXTENSIONS = ["csv", "tsv", "txt", "xlsx", "xls", "json"];
// ponytail: the file is re-sent to the engine on every analysis, so keep it
// small. Raise this once the engine caches files or reads from shared storage.
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

/**
 * Import an uploaded file: check it, let the engine read it, then store the
 * file and its metadata. The engine reads it *before* anything is saved, so
 * an unreadable file leaves no trace.
 */
export async function importDataset(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    throw new UserError("This file type is not supported. Please use a CSV, Excel or JSON file.");
  }
  if (file.size > MAX_SIZE_BYTES) throw new UserError("This file is larger than the 50 MB limit.");
  if (file.size === 0) throw new UserError("This file is empty.");

  const content = new Uint8Array(await file.arrayBuffer());
  const report = await profileFile({ content, fileName: file.name });
  const storageKey = await saveFile(content, extension);
  return createDataset({
    name: file.name.replace(/\.[^.]+$/, ""),
    fileName: file.name,
    storageKey,
    sizeBytes: file.size,
    ...summarize(report),
    importOptions: report.options,
  });
}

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

/** Gather what the engine needs to rebuild a dataset's prepared table. */
export async function engineInput(dataset: Awaited<ReturnType<typeof requireDataset>>): Promise<EngineInput> {
  return {
    content: new Uint8Array(await readStoredFile(dataset.storageKey)),
    fileName: dataset.fileName,
    options: dataset.importOptions as object,
    steps: dataset.steps as Step[],
  };
}

/** Load a dataset with a fresh quality report of its prepared data, or null if it does not exist. */
export async function getDatasetReport(id: string) {
  const dataset = await findDataset(id);
  if (!dataset) return null;
  const report = await profileFile(await engineInput(dataset));
  return { dataset, report };
}

/** Delete a dataset, everything built on it, and their stored files. */
export async function removeDataset(id: string) {
  const dataset = await requireDataset(id);
  // The database deletes dashboards and models with the dataset; model files have to be removed here.
  const models = await listModelsOfDataset(id);
  await deleteDataset(id);
  await Promise.all(models.map((model) => deleteStoredFile(model.storageKey)));
  await deleteStoredFile(dataset.storageKey);
}
