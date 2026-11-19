import { createModel, deleteModel, findModel } from "@/lib/db/models";
import { forecastSeries, predictWithModel, trainModel, type TrainSettings } from "@/lib/engine/client";
import { UserError } from "@/lib/errors";
import type { ForecastRequest } from "@/lib/ml/types";
import { deleteStoredFile, readStoredFile, saveFile } from "@/lib/storage";
import type { Step } from "@/lib/engine/types";
import { endOf } from "@/lib/pipeline/steps";
import { engineInput, requireDataset } from "./datasets";

/** Find a model (with its dataset) or fail with a message for the user. */
export async function requireModel(id: string) {
  const model = await findModel(id);
  if (!model) throw new UserError("This model no longer exists.");
  return model;
}

/**
 * Train a model that predicts one column of a dataset and save it.
 * @param features columns to learn from; null lets the engine use every suitable column.
 * @param stepId the step whose output it learns from. Default: the end of the pipeline.
 * @param algorithm the kind of model (see ALGORITHMS in engine/pybi/ml.py), or "auto" to compare them and keep the best.
 * @param settings the split and the comparison (see `train` in engine/pybi/ml.py); the engine's defaults otherwise.
 */
export async function trainAndSaveModel(datasetId: string, target: string, features: string[] | null, stepId?: string, algorithm = "auto", settings: TrainSettings = {}) {
  const dataset = await requireDataset(datasetId);
  const at = stepId ?? endOf(dataset.steps as Step[]);
  const { report, modelFile } = await trainModel(await engineInput(dataset, at), target, features, algorithm, settings);
  const storageKey = await saveFile(modelFile, "joblib");
  return createModel({ name: `Predict ${target}`, datasetId, stepId: at, target, task: report.task, report, storageKey });
}

/** What-if: ask a saved model for its prediction on one set of values. */
export async function predictCase(modelId: string, inputs: Record<string, string | number>) {
  const model = await requireModel(modelId);
  return predictWithModel(new Uint8Array(await readStoredFile(model.storageKey)), inputs);
}

/** Delete a model and its stored file. */
export async function removeModel(id: string) {
  const model = await requireModel(id);
  await deleteModel(id);
  await deleteStoredFile(model.storageKey);
}

/** Forecast a measure of a dataset, on its data at one step (default: the end of the pipeline). Nothing is saved: a forecast is cheap to recompute. */
export async function forecastDataset(datasetId: string, request: ForecastRequest, stepId?: string) {
  const dataset = await requireDataset(datasetId);
  return forecastSeries(await engineInput(dataset, stepId), request);
}
