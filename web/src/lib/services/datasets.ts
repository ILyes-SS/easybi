import { createDataset, deleteDataset, findDataset } from "@/lib/db/datasets";
import { profileFile } from "@/lib/engine/client";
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
  const report = await profileFile(content, file.name);
  const storageKey = await saveFile(content, extension);
  return createDataset({
    name: file.name.replace(/\.[^.]+$/, ""),
    fileName: file.name,
    storageKey,
    sizeBytes: file.size,
    rowCount: report.rows,
    columns: report.columns.map(({ name, type, role }) => ({ name, type, role })),
    importOptions: report.options,
  });
}

/** Load a dataset with a fresh quality report, or null if it does not exist. */
export async function getDatasetReport(id: string) {
  const dataset = await findDataset(id);
  if (!dataset) return null;
  const content = new Uint8Array(await readStoredFile(dataset.storageKey));
  const report = await profileFile(content, dataset.fileName, dataset.importOptions as object);
  return { dataset, report };
}

/** Delete a dataset and its stored file. */
export async function removeDataset(id: string) {
  const dataset = await findDataset(id);
  if (!dataset) throw new UserError("This dataset no longer exists.");
  await deleteDataset(id);
  await deleteStoredFile(dataset.storageKey);
}
