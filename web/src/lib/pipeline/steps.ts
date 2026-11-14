import type { Step } from "@/lib/engine/types";

// How the steps of a dataset hang together. A step reads from exactly one
// place: another step, or the raw file. So the pipeline is a tree whose root
// is the file, and "the data at a step" is the chain from the file to it.

/** The id that stands for the raw file (same value as in engine/pybi/steps.py). */
export const SOURCE = "source";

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
 */
export function endOf(steps: Step[]): string {
  const parents = new Set(steps.map(parentOf));
  return steps.findLast((step) => !parents.has(step.id))?.id ?? SOURCE;
}
