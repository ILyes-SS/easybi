import type { Edge, Node } from "@xyflow/react";
import type { Fix, Issue, Step, StepLogEntry } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";

/** What a node of the pipeline shows. One React component draws all four kinds. */
export type PipelineNodeData =
  | { kind: "source"; title: string; subtitle: string }
  | { kind: "step"; stepId: string; number: number; title: string; subtitle: string }
  | { kind: "add"; suggestions: { issue: string; fixes: Fix[] }[] }
  | { kind: "output"; icon: "dashboard" | "model" | "predict" | "export"; title: string; subtitle: string; href: string; download?: boolean }
  | { kind: "new-dashboard" };
export type PipelineNode = Node<PipelineNodeData>;

export type PipelineInput = {
  datasetId: string;
  fileName: string;
  /** Rows in the raw file, before any step. */
  sourceRows: number;
  steps: Step[];
  /** What each step did, in the same order as `steps`. */
  stepLog: StepLogEntry[];
  issues: Issue[];
  dashboards: { id: string; name: string }[];
  models: { id: string; name: string }[];
};

const COLUMN_WIDTH = 290;
const ROW_HEIGHT = 96;

/**
 * Turn a dataset into the nodes and links of its pipeline, read left to right:
 *
 *   file -> step 1 -> step 2 -> ... -> [ add a step | dashboards | models | downloads ]
 *
 * The links between steps come from each step's `inputs` (the ids of the steps
 * it reads from), the field that was stored from the start for this purpose.
 * Everything in the last column reads the prepared data, i.e. the last step.
 */
export function buildGraph(input: PipelineInput): { nodes: PipelineNode[]; edges: Edge[] } {
  const { datasetId, steps } = input;
  const nodes: PipelineNode[] = [
    { id: "source", type: "pipeline", position: { x: 0, y: 0 }, data: { kind: "source", title: input.fileName, subtitle: `${formatNumber(input.sourceRows)} rows` } },
  ];
  const edges: Edge[] = [];

  steps.forEach((step, index) => {
    const log = input.stepLog[index];
    const removed = log ? log.rowsBefore - log.rowsAfter : 0;
    nodes.push({
      id: step.id,
      type: "pipeline",
      position: { x: (index + 1) * COLUMN_WIDTH, y: 0 },
      data: {
        kind: "step",
        stepId: step.id,
        number: index + 1,
        title: log?.label ?? step.type,
        subtitle: removed > 0 ? `${formatNumber(removed)} rows removed` : "values changed",
      },
    });
    // No inputs means the step reads the raw file.
    for (const from of step.inputs.length ? step.inputs : ["source"]) edges.push({ id: `${from}-${step.id}`, source: from, target: step.id });
  });

  // The last column: what can be done next with the prepared data.
  const last = steps.at(-1)?.id ?? "source";
  const exportUrl = `/api/datasets/${datasetId}/export?format=`;
  const outputs: PipelineNode["data"][] = [
    { kind: "add", suggestions: input.issues.map((issue) => ({ issue: issue.message, fixes: issue.fixes })) },
    ...input.dashboards.map((dashboard) => ({ kind: "output" as const, icon: "dashboard" as const, title: dashboard.name, subtitle: "Dashboard", href: `/dashboards/${dashboard.id}` })),
    { kind: "new-dashboard" },
    ...input.models.map((model) => ({ kind: "output" as const, icon: "model" as const, title: model.name, subtitle: "Prediction model", href: `/models/${model.id}` })),
    { kind: "output", icon: "predict", title: "Predict or forecast", subtitle: "Train a model, forecast a trend", href: `/datasets/${datasetId}/predict` },
    { kind: "output", icon: "export", title: "Download CSV", subtitle: "Prepared data", href: `${exportUrl}csv`, download: true },
    { kind: "output", icon: "export", title: "Download Excel", subtitle: "Prepared data", href: `${exportUrl}xlsx`, download: true },
  ];
  const x = (steps.length + 1) * COLUMN_WIDTH;
  const top = (-(outputs.length - 1) * ROW_HEIGHT) / 2; // centre the column on the chain
  outputs.forEach((data, index) => {
    const id = `output-${index}`;
    nodes.push({ id, type: "pipeline", position: { x, y: top + index * ROW_HEIGHT }, data });
    // The "add a step" link is dashed: it is a possibility, not something that exists yet.
    edges.push({ id: `${last}-${id}`, source: last, target: id, animated: data.kind === "add", style: data.kind === "add" ? { strokeWidth: 2, strokeDasharray: "6 4" } : undefined });
  });
  return { nodes, edges };
}
