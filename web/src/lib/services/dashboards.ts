import { createDashboard, deleteDashboard, findDashboard, updateDashboard } from "@/lib/db/dashboards";
import type { Filter, Widget } from "@/lib/dashboard/types";
import { dashboardData } from "@/lib/engine/client";
import { UserError } from "@/lib/errors";
import { engineInput, requireDataset } from "./datasets";

const MAX_WIDGETS = 40;

/** Find a dashboard (with its dataset) or fail with a message for the user. */
export async function requireDashboard(id: string) {
  const dashboard = await findDashboard(id);
  if (!dashboard) throw new UserError("This dashboard no longer exists.");
  return dashboard;
}

/** Create an empty dashboard on a dataset. */
export async function newDashboard(datasetId: string) {
  const dataset = await requireDataset(datasetId);
  return createDashboard(dataset.id, `${dataset.name} dashboard`);
}

/** Rename a dashboard and/or replace its widgets. */
export async function saveDashboard(id: string, changes: { name?: string; widgets?: Widget[] }) {
  await requireDashboard(id);
  if (changes.name !== undefined && !changes.name.trim()) throw new UserError("A dashboard needs a name.");
  if (changes.widgets && changes.widgets.length > MAX_WIDGETS) {
    throw new UserError(`A dashboard can hold at most ${MAX_WIDGETS} charts and indicators.`);
  }
  await updateDashboard(id, { name: changes.name?.trim(), widgets: changes.widgets });
}

/** Delete a dashboard. */
export async function removeDashboard(id: string) {
  await requireDashboard(id);
  await deleteDashboard(id);
}

/**
 * Compute the numbers of some widgets on a dashboard's dataset.
 * The widgets are passed in rather than read from the database, so the chart
 * builder can preview a chart that is not saved yet.
 */
export async function computeDashboard(id: string, widgets: Widget[], filters: Filter[]) {
  const dashboard = await requireDashboard(id);
  return dashboardData(await engineInput(dashboard.dataset), widgets, filters);
}
