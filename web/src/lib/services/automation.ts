import { createHash } from "node:crypto";
import { createReport, listScheduledDashboards, listWatchedDatasets, recordRefresh } from "@/lib/db/automation";
import { updateDataset } from "@/lib/db/datasets";
import type { Filter } from "@/lib/dashboard/types";
import { profileFile } from "@/lib/engine/client";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { deleteStoredFile, listInbox, readInboxFile, saveFile } from "@/lib/storage";
import { exportDashboard, requireDashboard } from "./dashboards";
import { ALLOWED_EXTENSIONS, requireDataset, runDataset, summarize } from "./datasets";

// What happens without anyone clicking: new versions of files are picked up,
// pipelines run again on them, and dashboards are saved as reports on a schedule.

/**
 * Give a dataset a new version of its file. The pipeline, the dashboards and
 * the models stay: they are recomputed on the new data, since prepared data
 * is never stored. The change is written in the dataset's history.
 * @param origin where the file came from, for the history ("uploaded by hand", "inbox").
 */
export async function replaceFile(datasetId: string, content: Uint8Array<ArrayBuffer>, fileName: string, origin: string) {
  const dataset = await requireDataset(datasetId);
  try {
    const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXTENSIONS.includes(extension)) throw new UserError("This file type is not supported. Please use a CSV, Excel, JSON or SQL file.");
    // The engine reads the new file before anything is replaced: an unreadable file changes nothing.
    const report = await profileFile({ content, fileName });
    const storageKey = await saveFile(content, extension);
    // Without steps, the file is the end of the pipeline: its rows and columns are what lists show.
    const summary = (dataset.steps as Step[]).length === 0 ? summarize(report) : {};
    const updated = await updateDataset(datasetId, { storageKey, fileName, sizeBytes: content.byteLength, importOptions: report.options, ...summary });
    await deleteStoredFile(dataset.storageKey);

    // Run the pipeline again on the new data, and say in the history how it went.
    const run = await runDataset(updated);
    const failed = run.steps.filter((step) => step.status !== "ok").length;
    const steps = (dataset.steps as Step[]).length;
    const outcome = steps === 0 ? "" : failed ? ` ${failed} of the ${steps} steps could not run on it.` : ` The ${steps} steps ran again.`;
    await recordRefresh(datasetId, failed ? "failed" : "updated", `New file "${fileName}" (${origin}), ${report.rows} rows.${outcome}`, report.rows);
    return { rows: report.rows, failed };
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    await recordRefresh(datasetId, "failed", `The file "${fileName}" (${origin}) was not used: ${error.message}`);
    throw error;
  }
}

/** Make a dataset follow a file of the inbox folder (null stops following). The file is imported at the next check. */
export async function watchFile(datasetId: string, name: string | null) {
  await requireDataset(datasetId);
  if (name !== null && !(await listInbox()).includes(name)) {
    throw new UserError(`There is no file named "${name}" in the inbox folder. Put it there first.`);
  }
  await updateDataset(datasetId, { watchFile: name, fileHash: null });
}

/** Look at every watched file and import the ones that changed. Returns how many datasets were updated. */
export async function importChangedFiles(): Promise<number> {
  let updated = 0;
  for (const dataset of await listWatchedDatasets()) {
    const content = await readInboxFile(dataset.watchFile!);
    if (!content) continue; // not there (yet): keep the current data
    // A fingerprint of the content: it changes if and only if the file does.
    const fileHash = createHash("sha256").update(content).digest("hex");
    if (fileHash === dataset.fileHash) continue;
    // The fingerprint is saved even if the import fails, so a bad file is reported once, not at every check.
    await updateDataset(dataset.id, { fileHash });
    try {
      await replaceFile(dataset.id, new Uint8Array(content), dataset.watchFile!, "inbox");
      updated += 1;
    } catch (error) {
      if (!(error instanceof UserError)) throw error; // already written in the history by replaceFile
    }
  }
  return updated;
}

const PERIOD_DAYS = { day: 1, week: 7, month: 30 };
export type ReportPeriod = keyof typeof PERIOD_DAYS;
export const isReportPeriod = (value: unknown): value is ReportPeriod => typeof value === "string" && value in PERIOD_DAYS;

/** Save a dashboard as a report now: a standalone HTML file with the dashboard's saved filters. */
export async function saveReport(dashboardId: string) {
  const dashboard = await requireDashboard(dashboardId);
  const { html } = await exportDashboard(dashboardId, dashboard.filters as Filter[], false);
  return createReport(dashboardId, await saveFile(new TextEncoder().encode(html), "html"));
}

/** Save a report of every dashboard whose schedule says it is time. Returns how many were saved. */
export async function saveDueReports(): Promise<number> {
  let saved = 0;
  for (const dashboard of await listScheduledDashboards()) {
    const last = dashboard.reports[0]?.createdAt.getTime() ?? 0;
    const days = PERIOD_DAYS[dashboard.reportEvery as ReportPeriod] ?? 1;
    if (Date.now() - last < days * 24 * 3600 * 1000) continue;
    try {
      await saveReport(dashboard.id);
      saved += 1;
    } catch (error) {
      if (!(error instanceof UserError)) throw error; // e.g. the engine is off: try again at the next check
    }
  }
  return saved;
}

let running = false;

/**
 * One round of automation: import changed files, then save the reports that
 * are due (in that order, so a report shows the new data). Called every few
 * minutes by src/instrumentation.ts, and by the "Check now" button.
 */
export async function runAutomation() {
  if (running) return { updated: 0, reports: 0 }; // the previous round is still going
  running = true;
  try {
    return { updated: await importChangedFiles(), reports: await saveDueReports() };
  } finally {
    running = false;
  }
}
