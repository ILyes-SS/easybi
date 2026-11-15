"use client";

import { createContext, useContext } from "react";
import type { StepParams } from "@/lib/engine/types";
import type { FlowEdge } from "@/lib/pipeline/build-graph";

/** What nodes and links can ask the canvas to do. The canvas owns the server calls, so there is one place for them. */
export type PipelineActions = {
  datasetId: string;
  /** Every dataset, to offer them in a merge step. */
  datasets: { id: string; name: string }[];
  /** True while a change is being saved and the pipeline re-run. */
  pending: boolean;
  /** Open the panel of a node. */
  open: (nodeId: string) => void;
  /**
   * Add a step that reads from the node `after`. With `before`, the step is
   * inserted on the link between the two. Its panel opens once it exists,
   * unless `quiet`. Resolves to the new step's id, or null if it failed.
   */
  addStep: (type: string, after: string, before?: string, params?: StepParams, quiet?: boolean) => Promise<string | null>;
  removeStep: (stepId: string) => void;
  /** Delete a link: the node it led to waits, unlinked, until another link is drawn. */
  removeLink: (edge: FlowEdge) => void;
  /** Create a dashboard that reads from a node. */
  addDashboard: (nodeId: string) => void;
  /** Open the form that trains a model on the data of a node. */
  trainModel: (nodeId: string) => void;
};

export const PipelineContext = createContext<PipelineActions | null>(null);

export function usePipeline(): PipelineActions {
  const actions = useContext(PipelineContext);
  if (!actions) throw new Error("usePipeline must be used inside the pipeline canvas");
  return actions;
}
