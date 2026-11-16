import type { Step } from "@/lib/engine/types";

// How the steps of a dataset hang together. A step reads from exactly one
// place: another step, or the raw file. So the pipeline is a tree whose root
// is the file, and "the data at a step" is the chain from the file to it.

/** The id that stands for the raw file (same value as in engine/pybi/steps.py). */
export const SOURCE = "source";

/** The type of the steps that bring another uploaded file into the pipeline (same value as in engine/pybi/steps.py). */
export const FILE = "file";

/** What a step reads from once its link has been deleted: nothing. It does not run until it is linked again. */
export const UNLINKED = "none";

/**
 * The name under which a "merge" step asks for its second table: the data of
 * `dataset` as it comes out of `step` (empty = the end of that dataset's
 * pipeline). The engine builds the same text from the step's settings.
 */
export function mergeKey(params: { dataset?: unknown; step?: unknown }): string {
  return `${params.dataset ?? ""}@${params.step ?? ""}`;
}

/** Where each node sits on the canvas. */
export type Layout = Record<string, { x: number; y: number }>;

/** The id of what a step reads from. */
export function parentOf(step: Step): string {
  return step.inputs[0] ?? SOURCE;
}

/**
 * The chain of steps from the file to `at`, in the order they run.
 * Null when the chain is broken (a step that no longer exists, or a loop).
 */
export function pathTo(steps: Step[], at: string): Step[] | null {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const path: Step[] = [];
  for (let id = at; id !== SOURCE; ) {
    const step = byId.get(id);
    if (!step || path.includes(step)) return null;
    path.unshift(step);
    id = parentOf(step);
  }
  return path;
}

/**
 * The end of the pipeline: the last step that nothing else reads from (the
 * file itself when there are no steps). It is where things go when no step
 * is named: a step added by the assistant, a dashboard created from a template.
 * Steps that are not connected to the file (added on their own) are never the end,
 * nor a step that a merge reads as its second table (a file node merged into the main branch).
 */
export function endOf(steps: Step[]): string {
  const parents = new Set([...steps.map(parentOf), ...steps.flatMap((step) => (step.type === "merge" && typeof step.params.step === "string" ? [step.params.step] : []))]);
  return steps.findLast((step) => !parents.has(step.id) && pathTo(steps, step.id) !== null)?.id ?? SOURCE;
}
