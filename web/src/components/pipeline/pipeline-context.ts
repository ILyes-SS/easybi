"use client";

import { createContext, useContext } from "react";
import type { StepParams } from "@/lib/engine/types";
import type { FlowEdge } from "@/lib/pipeline/build-graph";
import type { TableEdit } from "@/lib/pipeline/step-types";

/**
 * Where a new node goes. `after`: the node it reads from ("none" = on its own,
 * linked by hand afterwards). `before`: the node after it, when it is inserted
 * on a link. `position`: where to draw it, for a node on its own.
 */
export type Place = { after: string; before?: string; position?: { x: number; y: number } };

/** What nodes and links can ask the canvas to do. The canvas owns the server calls, so there is one place for them. */
export type PipelineActions = {
  datasetId: string;
  /** Every dataset, to offer them in a merge step. */
  datasets: { id: string; name: string }[];
  /** True while a change is being saved and the pipeline re-run. */
  pending: boolean;
  /** Open the panel of a node. */
  open: (nodeId: string) => void;
  /** Open the sidebar that adds a node at a place. */
  openAdder: (place: Place) => void;
  /**
   * Add a step at `place`. Its node and panel show at once (its data follows), unless `quiet`.
   * Resolves to the new step's id, or null if it failed.
   */
  addStep: (type: string, place: Place, params?: StepParams, quiet?: boolean) => Promise<string | null>;
  /** Add several steps in a row at `place`, each reading the one before ("apply all the fixes"). Resolves to the last one's id, or null. */
  addSteps: (chain: { type: string; params: StepParams }[], place: Place, quiet?: boolean) => Promise<string | null>;
  /**
   * A change made by hand on a node's Output table. It joins that node when it is an "edit the table" step;
   * otherwise a new one is added right after the node (on its link, when it has one), and its panel opens.
   */
  editTable: (nodeId: string, edit: TableEdit) => void;
  /** Save a step's settings and run the pipeline again. Its node shows it is running meanwhile. */
  updateStep: (stepId: string, params: StepParams) => void;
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
