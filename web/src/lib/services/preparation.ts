import { randomUUID } from "node:crypto";
import { updateDataset } from "@/lib/db/datasets";
import { createRecipe, findRecipe } from "@/lib/db/recipes";
import { exportFile, profileFile } from "@/lib/engine/client";
import type { Step, StepParams } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { engineInput, requireDataset, summarize } from "./datasets";

type Dataset = Awaited<ReturnType<typeof requireDataset>>;

/**
 * Replace a dataset's steps, but only if the engine can actually run them.
 * Running them first means a broken step (e.g. a recipe that needs a column
 * this file does not have) is refused with an explanation instead of being
 * saved and breaking the dataset page.
 */
export async function saveSteps(dataset: Dataset, steps: Step[]) {
  const report = await profileFile({ ...(await engineInput(dataset)), steps });
  await updateDataset(dataset.id, { steps, ...summarize(report) });
}

/** Add a preparation step at the end of a dataset's steps. */
export async function addStep(datasetId: string, type: string, params: StepParams) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  const previous = steps.at(-1);
  // `inputs` records which step this one continues from (none = the raw file).
  const step: Step = { id: randomUUID(), type, params, inputs: previous ? [previous.id] : [] };
  await saveSteps(dataset, [...steps, step]);
}

/** Undo: remove the most recent step. The raw file is untouched, so nothing is lost. */
export async function undoLastStep(datasetId: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (steps.length === 0) throw new UserError("There is nothing to undo.");
  await saveSteps(dataset, steps.slice(0, -1));
}

/**
 * Remove any step of a dataset, not only the last one (used by the pipeline view).
 * The steps that read from it are re-linked to what it was reading from, so
 * the chain stays connected. The engine then re-runs the remaining steps: if
 * one of them cannot work without the removed step, the removal is refused.
 */
export async function removeStep(datasetId: string, stepId: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  const removed = steps.find((step) => step.id === stepId);
  if (!removed) throw new UserError("This step no longer exists.");
  const remaining = steps
    .filter((step) => step.id !== stepId)
    .map((step) => (step.inputs.includes(stepId) ? { ...step, inputs: removed.inputs } : step));
  await saveSteps(dataset, remaining);
}

/** Save a dataset's current steps as a named recipe that other datasets can reuse. */
export async function saveRecipe(datasetId: string, name: string) {
  const dataset = await requireDataset(datasetId);
  const steps = dataset.steps as Step[];
  if (!name.trim()) throw new UserError("Please give the recipe a name.");
  if (steps.length === 0) throw new UserError("There are no steps to save yet.");
  return createRecipe({ name: name.trim(), steps });
}

/** Replace a dataset's steps with those of a saved recipe (replay on a new file). */
export async function applyRecipe(datasetId: string, recipeId: string) {
  const dataset = await requireDataset(datasetId);
  const recipe = await findRecipe(recipeId);
  if (!recipe) throw new UserError("This recipe no longer exists.");
  await saveSteps(dataset, recipe.steps as Step[]);
}

/** Build the prepared data as a downloadable CSV or Excel file. */
export async function exportDataset(datasetId: string, format: "csv" | "xlsx") {
  const dataset = await requireDataset(datasetId);
  return { fileName: `${dataset.name}-prepared.${format}`, content: await exportFile(await engineInput(dataset), format) };
}
