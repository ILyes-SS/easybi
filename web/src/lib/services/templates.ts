import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createDashboard, updateDashboard } from "@/lib/db/dashboards";
import { fromDrafts } from "@/lib/dashboard/defaults";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { SOURCE } from "@/lib/pipeline/steps";
import { TEMPLATES } from "@/lib/templates";
import { importDataset } from "./datasets";
import { saveSteps } from "./preparation";

/**
 * Create a dataset and a dashboard from a template. It goes through exactly
 * the same functions as a manual upload, clean and build, so a template
 * cannot do anything a user could not do by hand.
 */
export async function createFromTemplate(templateId: string) {
  const template = TEMPLATES.find((candidate) => candidate.id === templateId);
  if (!template) throw new UserError("This template does not exist.");

  const content = await readFile(path.join(process.cwd(), "..", "datasets", template.file));
  const dataset = await importDataset(new File([new Uint8Array(content)], template.file));

  // Chain the steps like the interface does: each one continues from the previous.
  const steps: Step[] = [];
  for (const step of template.steps) steps.push({ ...step, id: randomUUID(), inputs: steps.length ? [steps[steps.length - 1].id] : [] });
  await saveSteps(dataset, steps, true);

  // The dashboard reads the cleaned data: the last step.
  const dashboard = await createDashboard(dataset.id, template.name, steps.at(-1)?.id ?? SOURCE);
  return updateDashboard(dashboard.id, { widgets: fromDrafts(template.widgets) });
}
