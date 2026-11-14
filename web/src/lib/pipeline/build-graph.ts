import type { Edge, Node } from "@xyflow/react";
import type { ColumnSummary, PipelineRun, Step, StepParams } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";
import { type Layout, parentOf, SOURCE } from "./steps";
import { STEP_TYPES } from "./step-types";

/** "ok": ran (green). "error": failed (red). "skipped": could not run because of something before it (grey). */
export type NodeStatus = "ok" | "error" | "skipped";

/** What a node of the pipeline shows. One React component draws all four kinds. */
export type PipelineNodeData = {
  title: string;
  subtitle: string;
  status: NodeStatus;
  /** Why the node is red or grey. */
  error?: string;
  /** The step whose output this node shows in its panel: itself for the file and the steps, the step it reads for the others. */
  at: string;
} & (
  | { kind: "source"; columns: ColumnSummary[] }
  | { kind: "step"; type: string; params: StepParams; reads: string; columns?: ColumnSummary[] }
  | { kind: "dashboard" | "model"; href: string }
);
export type PipelineNode = Node<PipelineNodeData>;

/** What a link shows: how many rows flow through it, and whether a step can be inserted on it. */
export type FlowEdgeData = { rows: number | null; insertable: boolean };
export type FlowEdge = Edge<FlowEdgeData>;

export type PipelineInput = {
  fileName: string;
  steps: Step[];
  /** How the engine's run of the whole pipeline went. */
  run: PipelineRun;
  /** Saved node positions. */
  layout: Layout;
  dashboards: { id: string; name: string; stepId: string }[];
  models: { id: string; name: string; stepId: string }[];
};

// Nodes are 256px wide: the rest of a column is the room a link needs for its row count and its "+".
export const COLUMN_WIDTH = 400;
export const ROW_HEIGHT = 120;

const rowsText = (rows: number) => `${formatNumber(rows)} rows`;

/**
 * Turn a dataset into the nodes and links of its pipeline:
 *
 *   file -> step -> step -> dashboard
 *              \-> step -> model
 *
 * Links come from each step's `inputs` and from the `stepId` of dashboards
 * and models. Colours and row counts come from the engine's run.
 */
export function buildGraph(input: PipelineInput): { nodes: PipelineNode[]; edges: FlowEdge[] } {
  const { run } = input;
  const data = new Map<string, PipelineNodeData>();
  const reads = new Map<string, string>(); // node id -> the node it reads from
  const rowsOut = new Map<string, number>([[SOURCE, run.source.rows]]); // only for nodes that produced data

  data.set(SOURCE, { kind: "source", at: SOURCE, title: input.fileName, subtitle: rowsText(run.source.rows), status: "ok", columns: run.source.columns });

  input.steps.forEach((step, index) => {
    const result = run.steps[index];
    const ok = result.status === "ok";
    if (ok) rowsOut.set(step.id, result.rowsAfter!);
    const removed = (result.rowsBefore ?? 0) - (result.rowsAfter ?? 0);
    reads.set(step.id, parentOf(step));
    data.set(step.id, {
      kind: "step",
      at: step.id,
      type: step.type,
      params: step.params,
      reads: parentOf(step),
      columns: result.columns,
      title: result.label ?? STEP_TYPES[step.type]?.label ?? step.type,
      subtitle: !ok ? "" : removed > 0 ? `${formatNumber(removed)} rows removed` : rowsText(result.rowsAfter!),
      status: result.status,
      error: result.error ?? undefined,
    });
  });

  // Dashboards and models hang from the step they read. They are fine as long as that step produced data.
  const readers = [
    ...input.dashboards.map((dashboard) => ({ ...dashboard, kind: "dashboard" as const, href: `/dashboards/${dashboard.id}`, subtitle: "Dashboard" })),
    ...input.models.map((model) => ({ ...model, kind: "model" as const, href: `/models/${model.id}`, subtitle: "Prediction model" })),
  ];
  for (const reader of readers) {
    const id = `${reader.kind}:${reader.id}`;
    const connected = data.has(reader.stepId);
    if (connected) reads.set(id, reader.stepId);
    data.set(id, {
      kind: reader.kind,
      at: reader.stepId,
      href: reader.href,
      title: reader.name,
      subtitle: reader.subtitle,
      status: rowsOut.has(reader.stepId) ? "ok" : "skipped",
      error: rowsOut.has(reader.stepId) ? undefined : connected ? "The step it reads from did not run." : "Not connected: drag a link from a step to this node.",
    });
  }

  // Positions: where the user left the node, otherwise one column to the right
  // of what it reads from, below its siblings.
  // ponytail: this fallback does not look for free space, so branches added
  // outside the canvas (by the assistant) can overlap until they are dragged.
  const children = new Map<string, string[]>();
  for (const [id, parent] of reads) children.set(parent, [...(children.get(parent) ?? []), id]);
  const placed = new Map<string, { x: number; y: number }>();
  let unconnected = 0;
  function place(id: string): { x: number; y: number } {
    const known = placed.get(id) ?? input.layout[id];
    if (known) return known;
    const parent = reads.get(id);
    placed.set(id, { x: 0, y: 0 }); // set before looking at the parent, so a loop in the data cannot recurse forever
    let position = { x: 0, y: 0 };
    if (id !== SOURCE && (parent === undefined || !data.has(parent))) position = { x: 0, y: ++unconnected * ROW_HEIGHT + 60 };
    else if (parent !== undefined) {
      const from = place(parent);
      position = { x: from.x + COLUMN_WIDTH, y: from.y + children.get(parent)!.indexOf(id) * ROW_HEIGHT };
    }
    placed.set(id, position);
    return position;
  }

  const nodes: PipelineNode[] = [...data].map(([id, nodeData]) => ({ id, type: "pipeline", position: place(id), data: nodeData }));
  const edges: FlowEdge[] = [...reads]
    .filter(([, parent]) => data.has(parent))
    .map(([id, parent]) => ({
      id: `${parent}->${id}`,
      source: parent,
      target: id,
      type: "flow",
      data: { rows: rowsOut.get(parent) ?? null, insertable: data.get(id)!.kind !== "model" },
    }));
  return { nodes, edges };
}
