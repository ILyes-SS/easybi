import { randomUUID } from "node:crypto";
import { findDashboard, moveReaders, updateDashboard } from "@/lib/db/dashboards";
import { updateDataset } from "@/lib/db/datasets";
import { createRecipe, findRecipe } from "@/lib/db/recipes";
import { exportFile } from "@/lib/engine/client";
import type { Step, StepParams } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { endOf, FILE, type Layout, parentOf, pathTo, SOURCE, UNLINKED } from "@/lib/pipeline/steps";
import { engineInput, requireDataset, runDataset, storeUpload } from "./datasets";

type Dataset = Awaited<ReturnType<typeof requireDataset>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Canvas nodes that are not steps carry a prefix: a dashboard is "dashboard:<its id>". */
const DASHBOARD = "dashboard:";

/**
 * Replace a dataset's steps (the whole pipeline, branches included).
 *
 * The engine runs them first. With `strict`, the change is refused if any
 * step fails, with the engine's explanation. Without it, the steps are saved
 * as they are, like in n8n: a failing step is shown in red on the canvas and
 * can be fixed there.
 */
export async function saveSteps(dataset: Dataset, steps: Step[], strict = false) {
  const run = await runDataset(dataset, steps);
  const failed = run.steps.find((result) => result.status !== "ok");
  if (strict && failed) throw new UserError(failed.error ?? "One of the steps could not run.");

  // Keep the summary shown in lists (rows, columns) in line with the end of the pipeline, when it runs.
  const end = endOf(steps);
  const last = run.steps.find((result) => result.id === end);
  const summary =
    end === SOURCE ? { rowCount: run.source.rows, columns: run.source.columns }
    : last?.columns ? { rowCount: last.rowsAfter ?? 0, columns: last.columns }
    : {};
  await updateDataset(dataset.id, { steps, ...summary });
}

/**
 * Add a preparation step to a dataset.
 * @param where.after  id of the node it reads from ("source" = the file, "none" = nothing yet: it waits,
 *                     unlinked, until a link is drawn). Default: the end of the pipeline.
 * @param where.before id of a node that read from `after` and must now read from the new step
 *                     (insert in the middle of a link). A step id, or "dashboard:<id>".
 * @param where.strict refuse the step if it cannot run (see `saveSteps`).
 * @returns the new step.
 */
export async function addStep(datasetId: string, type: string, params: StepParams, where: { after?: string; before?: string; strict?: boolean; ids?: (string | undefined)[] } = {}) {
  return (await addSteps(datasetId, [{ type, params }], where))[0];
}

/**
 * Add several steps in a row, each reading the one before ("apply all the
 * fixes"), saved and run once. `where`: see `addStep`; `before` then reads the last one.
 * `where.ids`: the ids the canvas gave the new steps, to draw them before they exist here.
 * One that is not a fresh UUID is replaced.
 * @returns the new steps, in order.
 */
export async function addSteps(datasetId: string, chain: { type: string; params: StepParams }[], where: { after?: string; before?: string; strict?: boolean; ids?: (string | undefined)[] } = {}) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (chain.length === 0) throw new UserError("There is no step to add.");
  // A file node reads nothing: it starts a branch of its own, on its own file.
  const after = chain[0].type === FILE ? SOURCE : (where.after ?? endOf(steps));
  if (chain[0].type === FILE) where = { ...where, before: undefined };
  if (after !== UNLINKED && !pathTo(steps, after)) throw new UserError("The step to continue from no longer exists.");
  let reads = after;
  const taken = new Set(steps.map((step) => step.id));
  const added = chain.map(({ type, params }, index): Step => {
    const wanted = where.ids?.[index];
    const id = wanted && UUID.test(wanted) && !taken.has(wanted) ? wanted : randomUUID();
    taken.add(id);
    const step = { id, type, params, inputs: reads === SOURCE ? [] : [reads] };
    reads = step.id;
    return step;
  });
  const last = added.at(-1)!;

  // The new steps go right after the one they read from, so the list stays in running order.
  const index = steps.findIndex((other) => other.id === after) + 1;
  const next = [...steps.slice(0, index), ...added, ...steps.slice(index)].map((other) =>
    other.id === where.before && parentOf(other) === after ? { ...other, inputs: [last.id] } : other,
  );
  await saveSteps(dataset, next, where.strict);
  if (where.before?.startsWith(DASHBOARD)) await connect(datasetId, last.id, where.before);
  return added;
}

/** Change the settings of a step. It is saved even if it then fails: the canvas shows why. */
export async function updateStep(datasetId: string, stepId: string, params: StepParams) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (!steps.some((step) => step.id === stepId)) throw new UserError("This step no longer exists.");
  await saveSteps(dataset, steps.map((step) => (step.id === stepId ? { ...step, params } : step)));
}

/**
 * Draw a link: make the node `to` read from the node `from` (a step, or
 * "source" for the file). A node reads from one place only, so this replaces
 * its previous link. `to` is a step id or "dashboard:<id>".
 *
 * `from` = "none" deletes the link instead: the node waits, unlinked.
 * `port` = "other" is the second input of a merge step: the table it merges with.
 */
export async function connect(datasetId: string, from: string, to: string, port?: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  const upstream = from === UNLINKED ? [] : pathTo(steps, from);
  if (!upstream) throw new UserError("The step to read from no longer exists.");

  if (port === "other") {
    const merge = steps.find((step) => step.id === to && step.type === "merge");
    if (!merge) throw new UserError("Only a merge step has a second input.");
    if (upstream.some((step) => step.id === to)) throw new UserError("A step cannot read from a step that comes after it.");
    // The second table is named in the step's settings (see `mergeKey`); a deleted link clears them.
    const params: StepParams = { ...merge.params, dataset: datasetId, step: from };
    if (from === UNLINKED) {
      delete params.dataset;
      delete params.step;
    }
    await saveSteps(dataset, steps.map((step) => (step.id === to ? { ...step, params } : step)));
    return;
  }

  if (to.startsWith(DASHBOARD)) {
    const dashboard = await findDashboard(to.slice(DASHBOARD.length));
    if (dashboard?.datasetId !== datasetId) throw new UserError("This dashboard no longer exists.");
    await updateDashboard(dashboard.id, { stepId: from });
    return;
  }
  const target = steps.find((step) => step.id === to);
  if (!target) throw new UserError("This step no longer exists.");
  if (target.type === FILE) throw new UserError("A file node reads its own file: nothing can be linked into it.");
  // `upstream` is everything `from` depends on. If `to` is in it, the data would go round in circles.
  if (upstream.some((step) => step.id === to)) throw new UserError("A step cannot read from a step that comes after it.");
  await saveSteps(dataset, steps.map((step) => (step.id === to ? { ...step, inputs: from === SOURCE ? [] : [from] } : step)));
}

/** Undo: remove the step at the end of the pipeline. The raw file is untouched, so nothing is lost. */
export async function undoLastStep(datasetId: string) {
  const dataset = await requireDataset(datasetId);
  const end = endOf(dataset.steps as Step[]);
  if (end === SOURCE) throw new UserError("There is nothing to undo.");
  await removeStep(datasetId, end);
}

/**
 * Remove any step of a dataset. Whatever read from it (steps, dashboards,
 * models) is re-linked to what it was reading from, so nothing is left dangling.
 */
export async function removeStep(datasetId: string, stepId: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  const removed = steps.find((step) => step.id === stepId);
  if (!removed) throw new UserError("This step no longer exists.");
  // What read a file node is left unlinked: re-linking it to the main file would silently run it on other data.
  const instead = removed.type === FILE ? [UNLINKED] : removed.inputs;
  const remaining = steps
    .filter((step) => step.id !== stepId)
    .map((step) => (step.inputs.includes(stepId) ? { ...step, inputs: instead } : step));
  await saveSteps(dataset, remaining);
  await moveReaders(datasetId, stepId, removed.type === FILE ? UNLINKED : parentOf(removed));
}

/**
 * Put an uploaded file in a file node (replacing the one it had). The file is
 * checked and read by the engine first, then the pipeline runs again with it.
 */
export async function uploadToFileNode(datasetId: string, stepId: string, file: File) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (!steps.some((step) => step.id === stepId && step.type === FILE)) throw new UserError("This file node no longer exists.");
  const { storageKey } = await storeUpload(file);
  // ponytail: the file it replaces is kept. Recipes and dashboard replays copy steps, so another
  // workflow may name the same file; delete stored files once nothing references them, if disk space matters.
  await saveSteps(dataset, steps.map((step) => (step.id === stepId ? { ...step, params: { file: storageKey, name: file.name } } : step)));
}

/** Remember where nodes were dragged on the canvas. `positions` only needs the nodes that moved. */
export async function saveLayout(datasetId: string, positions: Layout) {
  const dataset = await requireDataset(datasetId);
  const layout = { ...(dataset.layout as Layout) };
  for (const [id, point] of Object.entries(positions).slice(0, 500)) {
    // Only plain coordinates are stored, whatever was sent.
    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) layout[id.slice(0, 100)] = { x: Math.round(point.x), y: Math.round(point.y) };
  }
  await updateDataset(datasetId, { layout });
}

/** Save a dataset's current steps as a named recipe that other datasets can reuse. */
export async function saveRecipe(datasetId: string, name: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (!name.trim()) throw new UserError("Please give the recipe a name.");
  if (steps.length === 0) throw new UserError("There are no steps to save yet.");
  return createRecipe({ name: name.trim(), steps });
}

/**
 * Replace a dataset's steps with those of a saved recipe (replay on a new
 * file). Refused if a step does not fit this file. Dashboards and models that
 * read from a step that is gone are moved to the end of the new pipeline.
 */
export async function applyRecipe(datasetId: string, recipeId: string) {
  const dataset = await requireDataset(datasetId);
  const recipe = await findRecipe(recipeId);
  if (!recipe) throw new UserError("This recipe no longer exists.");
  const steps = recipe.steps as Step[];
  await saveSteps(dataset, steps, true);
  await moveReaders(datasetId, { notIn: [SOURCE, ...steps.map((step) => step.id)] }, endOf(steps));
}

/** Build a dataset's data at one step (by default the end of the pipeline) as a downloadable CSV or Excel file. */
export async function exportDataset(datasetId: string, format: "csv" | "xlsx", at?: string) {
  const dataset = await requireDataset(datasetId);
  return { fileName: `${dataset.name}-prepared.${format}`, content: await exportFile(await engineInput(dataset, at), format) };
}
