import { listReportFiles } from "@/lib/db/automation";
import { createDashboard, deleteDashboard, findDashboard, updateDashboard } from "@/lib/db/dashboards";
import { deleteDataset } from "@/lib/db/datasets";
import { autoTitle, fromDrafts } from "@/lib/dashboard/defaults";
import { buildDashboardHtml } from "@/lib/dashboard/export-html";
import { placeNew, withLayouts } from "@/lib/dashboard/layout";
import type { Filter, Widget, WidgetDraft } from "@/lib/dashboard/types";
import { dashboardData, suggestWidgets } from "@/lib/engine/client";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { endOf, pathTo } from "@/lib/pipeline/steps";
import { deleteStoredFile } from "@/lib/storage";
import { engineInput, importDataset, requireDataset } from "./datasets";
import { saveSteps } from "./preparation";

const MAX_WIDGETS = 40;

/** Find a dashboard (with its dataset) or fail with a message for the user. */
export async function requireDashboard(id: string) {
  const dashboard = await findDashboard(id);
  if (!dashboard) throw new UserError("This dashboard no longer exists.");
  return dashboard;
}

/**
 * Create an empty dashboard on a dataset.
 * @param stepId the step whose output it reads ("source" = the raw file). Default: the end of the pipeline.
 */
export async function newDashboard(datasetId: string, stepId?: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  const at = stepId ?? endOf(steps);
  if (!pathTo(steps, at)) throw new UserError("The step to read from no longer exists.");
  return createDashboard(dataset.id, `${dataset.name} dashboard`, at);
}

/** Rename a dashboard, replace its widgets, remember the filters currently applied to it, and/or set how often it is saved as a report. */
export async function saveDashboard(id: string, changes: { name?: string; widgets?: Widget[]; filters?: Filter[]; reportEvery?: string | null }) {
  await requireDashboard(id);
  if (changes.name !== undefined && !changes.name.trim()) throw new UserError("A dashboard needs a name.");
  if (changes.widgets && changes.widgets.length > MAX_WIDGETS) {
    throw new UserError(`A dashboard can hold at most ${MAX_WIDGETS} charts and indicators.`);
  }
  await updateDashboard(id, { name: changes.name?.trim(), widgets: changes.widgets, filters: changes.filters, reportEvery: changes.reportEvery });
}

/** Delete a dashboard. */
export async function removeDashboard(id: string) {
  await requireDashboard(id);
  // The database deletes the saved reports with the dashboard; their files have to be removed here.
  const files = await listReportFiles({ dashboardId: id });
  await deleteDashboard(id);
  await Promise.all(files.map(deleteStoredFile));
}

/**
 * Compute the numbers of some widgets on a dashboard's dataset.
 * The widgets are passed in rather than read from the database, so the chart
 * builder can preview a chart that is not saved yet.
 */
export async function computeDashboard(id: string, widgets: Widget[], filters: Filter[]) {
  const dashboard = await requireDashboard(id);
  return dashboardData(await engineInput(dashboard.dataset, dashboard.stepId), widgets, filters);
}

/** Fill an empty dashboard with the charts and indicators the engine suggests for its data. */
export async function suggestDashboard(id: string) {
  const dashboard = await requireDashboard(id);
  const widgets = fromDrafts(await suggestWidgets(await engineInput(dashboard.dataset, dashboard.stepId)));
  await updateDashboard(id, { widgets });
}

/** Copy a dashboard (same dataset, same step, same widgets) and return the copy. */
export async function duplicateDashboard(id: string) {
  const dashboard = await requireDashboard(id);
  const copy = await createDashboard(dashboard.datasetId, `${dashboard.name} (copy)`, dashboard.stepId);
  return updateDashboard(copy.id, { widgets: dashboard.widgets as Widget[] });
}

/**
 * Recipe replay: build the same dashboard on a new file with the same columns
 * (for example next month's export). The new file is imported, the original
 * dataset's whole pipeline is applied to it, and the dashboard is copied onto
 * it, reading from the same step. If the steps do not fit the new file, nothing is kept.
 */
export async function replayDashboard(id: string, file: File) {
  const dashboard = await requireDashboard(id);
  const dataset = await importDataset(file);
  try {
    await saveSteps(dataset, dashboard.dataset.steps as Step[], true);
  } catch (error) {
    await deleteDataset(dataset.id);
    await deleteStoredFile(dataset.storageKey);
    throw error;
  }
  const copy = await createDashboard(dataset.id, `${dashboard.name} (${dataset.name})`, dashboard.stepId);
  return updateDashboard(copy.id, { widgets: dashboard.widgets as Widget[] });
}

/** Build the dashboard as a standalone HTML page (see `buildDashboardHtml`). */
export async function exportDashboard(id: string, filters: Filter[], autoPrint: boolean) {
  const dashboard = await requireDashboard(id);
  const widgets = withLayouts(dashboard.widgets as Widget[]);
  const data = await dashboardData(await engineInput(dashboard.dataset, dashboard.stepId), widgets, filters);
  const html = await buildDashboardHtml({ name: dashboard.name, datasetName: dashboard.dataset.name, widgets, data, filters, autoPrint });
  return { fileName: `${dashboard.name}.html`, html };
}

/**
 * Add one chart or indicator to a dashboard from its description alone: the
 * id, the position on the grid and (unless given) the title are filled in.
 * Used by the MCP tools, where an assistant describes a chart in words.
 */
export async function addWidget(id: string, draft: WidgetDraft, title?: string) {
  const dashboard = await requireDashboard(id);
  const widgets = withLayouts(dashboard.widgets as Widget[]);
  const widget = { ...draft, id: crypto.randomUUID(), title: title?.trim() || autoTitle(draft), layout: placeNew(widgets, draft.kind) } as Widget;
  await saveDashboard(id, { widgets: [...widgets, widget] });
  return widget;
}
