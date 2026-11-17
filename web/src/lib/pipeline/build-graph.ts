import type { Edge, Node } from "@xyflow/react";
import type { ColumnSummary, Issue, PipelineRun, Step, StepParams, TablePreview } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";
import type { ModelReport } from "@/lib/ml/types";
import { FILE, type Layout, parentOf, SOURCE, UNLINKED } from "./steps";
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
  /** Drawn by the canvas while the server creates it (optimistic): it has no data yet. */
  adding?: boolean;
  /** Its new settings are being saved and run: what it shows is from before. */
  running?: boolean;
} & (
  // `table`: the first rows the node produced, shown in its panel and in the panels of the nodes that read it.
  // `issues`: the quality problems of that data, offered as fixes when a node is added after it.
  | { kind: "source"; columns: ColumnSummary[]; table?: TablePreview; issues?: Issue[] }
  | { kind: "step"; type: string; params: StepParams; reads: string; columns?: ColumnSummary[]; table?: TablePreview; issues?: Issue[] }
  | { kind: "dashboard"; href: string }
  | { kind: "model"; href: string; report: ModelReport }
  // Another dataset that a merge step reads: shown so the second link of the merge has a visible origin.
  | { kind: "external"; href: string }
);
export type PipelineNode = Node<PipelineNodeData>;

/**
 * What a link shows: how many rows flow through it, whether a step can be
 * inserted on it and whether it can be deleted. `port` = "other" marks the
 * second input of a merge step.
 */
export type FlowEdgeData = { rows: number | null; insertable: boolean; removable: boolean; port?: "other" };
export type FlowEdge = Edge<FlowEdgeData>;

export type PipelineInput = {
  fileName: string;
  steps: Step[];
  /** How the engine's run of the whole pipeline went. */
  run: PipelineRun;
  /** Saved node positions. */
  layout: Layout;
  dashboards: { id: string; name: string; stepId: string }[];
  models: { id: string; name: string; stepId: string; report: unknown }[];
  /** This dataset's id and the names of all datasets, to draw what merge steps read. */
  datasetId: string;
  datasets: { id: string; name: string }[];
};

/** A node is a square of this size (px), with its name written under it. */
export const NODE_SIZE = 64;
// A column leaves room for the names under the nodes and for the row count on the links between them.
export const COLUMN_WIDTH = 240;
export const ROW_HEIGHT = 140;
/** Two nodes closer than this (between their top-left corners) would cover each other or their names. */
export const NODE_ROOM = { x: 190, y: 120 };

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

  data.set(SOURCE, { kind: "source", at: SOURCE, title: input.fileName, subtitle: rowsText(run.source.rows), status: "ok", columns: run.source.columns, table: run.source.table, issues: run.source.issues });

  input.steps.forEach((step, index) => {
    const result = run.steps[index];
    const ok = result.status === "ok";
    if (ok) rowsOut.set(step.id, result.rowsAfter!);
    // A file node reads nothing (its link to the file is only formal): no link is drawn, and its rows are just its rows.
    const isFile = step.type === FILE;
    const removed = isFile ? 0 : (result.rowsBefore ?? 0) - (result.rowsAfter ?? 0);
    if (!isFile) reads.set(step.id, parentOf(step));
    data.set(step.id, {
      kind: "step",
      at: step.id,
      type: step.type,
      params: step.params,
      reads: isFile ? UNLINKED : parentOf(step),
      columns: result.columns,
      table: result.table,
      issues: result.issues,
      title: result.label ?? STEP_TYPES[step.type]?.label ?? step.type,
      subtitle: !ok ? "" : removed > 0 ? `${formatNumber(removed)} rows removed` : result.rowsChanged ? `${formatNumber(result.rowsChanged)} rows changed` : rowsText(result.rowsAfter!),
      status: result.status,
      error: result.error ?? undefined,
    });
  });

  // Dashboards and models hang from the step they read. They are fine as long as that step produced data.
  const readers = [
    ...input.dashboards.map((dashboard) => ({ ...dashboard, kind: "dashboard" as const, href: `/dashboards/${dashboard.id}`, subtitle: "Dashboard" })),
    ...input.models.map((model) => ({ ...model, kind: "model" as const, href: `/models/${model.id}`, subtitle: `Model · ${(model.report as ModelReport).algorithmName ?? "Random forest"}` })),
  ];
  for (const reader of readers) {
    const id = `${reader.kind}:${reader.id}`;
    const connected = data.has(reader.stepId);
    if (connected) reads.set(id, reader.stepId);
    data.set(id, {
      ...(reader.kind === "model" ? { kind: "model", report: reader.report as ModelReport } : { kind: "dashboard" }),
      at: reader.stepId,
      href: reader.href,
      title: reader.name,
      subtitle: reader.subtitle,
      status: rowsOut.has(reader.stepId) ? "ok" : "skipped",
      error: rowsOut.has(reader.stepId) ? undefined : connected ? "The step it reads from did not run." : "Not connected: drag a link from a step to this node.",
    });
  }

  // The second input of merge steps: another step of this pipeline, or another dataset (drawn as a small node of its own).
  const seconds: FlowEdge[] = [];
  for (const step of input.steps) {
    const { dataset, step: from } = step.params;
    if (step.type !== "merge" || typeof dataset !== "string") continue;
    let origin = typeof from === "string" ? from : "";
    if (dataset !== input.datasetId) {
      const other = input.datasets.find((candidate) => candidate.id === dataset);
      if (!other) continue;
      origin = `external:${step.id}`;
      data.set(origin, { kind: "external", at: SOURCE, href: `/datasets/${other.id}`, title: other.name, subtitle: "Another dataset", status: "ok" });
    }
    if (!data.has(origin)) continue;
    seconds.push({ id: `${origin}->${step.id}:other`, source: origin, target: step.id, targetHandle: "other", type: "flow", data: { rows: rowsOut.get(origin) ?? null, insertable: false, removable: true, port: "other" } });
  }

  // Positions: where the user left the node, otherwise one column to the right
  // of what it reads from, below its siblings.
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
    const feeds = id.startsWith("external:") ? seconds.find((edge) => edge.source === id)?.target : undefined;
    if (feeds) {
      const merge = place(feeds); // another dataset sits below-left of the merge step it feeds
      position = { x: merge.x - COLUMN_WIDTH, y: merge.y + ROW_HEIGHT };
    } else if (id !== SOURCE && (parent === undefined || !data.has(parent))) position = { x: 0, y: ++unconnected * ROW_HEIGHT + 60 };
    else if (parent !== undefined) {
      const from = place(parent);
      position = { x: from.x + COLUMN_WIDTH, y: from.y + children.get(parent)!.indexOf(id) * ROW_HEIGHT };
    }
    // Go down until the spot is free, so a new node never lands on another one.
    const others = [...Object.entries(input.layout), ...placed].filter(([other]) => other !== id && data.has(other)).map(([, point]) => point);
    while (others.some((point) => Math.abs(point.x - position.x) < NODE_ROOM.x && Math.abs(point.y - position.y) < NODE_ROOM.y)) {
      position = { x: position.x, y: position.y + ROW_HEIGHT };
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
      // A model keeps the data it was trained on, so its link is fixed.
      data: { rows: rowsOut.get(parent) ?? null, insertable: data.get(id)!.kind !== "model", removable: data.get(id)!.kind !== "model" },
    }));
  return { nodes, edges: [...edges, ...seconds] };
}
