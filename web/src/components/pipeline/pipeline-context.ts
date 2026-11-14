"use client";

import { createContext, useContext } from "react";
import type { StepParams } from "@/lib/engine/types";

/** What nodes and links can ask the canvas to do. The canvas owns the server calls, so there is one place for them. */
export type PipelineActions = {
  datasetId: string;
  /** True while a change is being saved and the pipeline re-run. */
  pending: boolean;
  /** Open the panel of a node. */
  open: (nodeId: string) => void;
  /**
   * Add a step that reads from the node `after`. With `before`, the step is
   * inserted on the link between the two. Its panel opens once it exists.
   */
  addStep: (type: string, after: string, before?: string, params?: StepParams) => void;
  removeStep: (stepId: string) => void;
};

export const PipelineContext = createContext<PipelineActions | null>(null);

export function usePipeline(): PipelineActions {
  const actions = useContext(PipelineContext);
  if (!actions) throw new Error("usePipeline must be used inside the pipeline canvas");
  return actions;
}
