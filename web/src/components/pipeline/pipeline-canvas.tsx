"use client";

import { Background, type Connection, Controls, MiniMap, Panel, ReactFlow, useNodesState } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useTheme } from "next-themes";
import { LoaderCircle } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { StepParams } from "@/lib/engine/types";
import { COLUMN_WIDTH, type FlowEdge, type PipelineNode, ROW_HEIGHT } from "@/lib/pipeline/build-graph";
import { defaultParams } from "@/lib/pipeline/step-types";
import type { Layout } from "@/lib/pipeline/steps";
import { useAction } from "@/lib/use-action";
import { FlowEdgeView } from "./flow-edge";
import { NodePanel } from "./node-panel";
import { type PipelineActions, PipelineContext } from "./pipeline-context";
import { PipelineNodeView } from "./pipeline-node";

// Declared outside the component: React Flow wants the same objects on every render.
const nodeTypes = { pipeline: PipelineNodeView };
const edgeTypes = { flow: FlowEdgeView };
const noSubscription = () => () => {}; // nothing to listen to: "live" changes only once, when the page becomes interactive
const MINIMAP_COLORS = { ok: "#10b981", error: "#ef4444", skipped: "#a1a1aa" };

/**
 * The pipeline of a dataset as a canvas of connected nodes, in the spirit of n8n.
 *
 * - click a node: its panel opens (input, settings, output)
 * - drag from a node's right dot to another node's left dot: that node now reads from it
 * - "+" under a node or on a link: add a step there
 * - drag a node: its new place is remembered
 *
 * The server owns the pipeline. Every change is sent to it, the engine runs
 * the pipeline again, and the page comes back with fresh `nodes` and `edges`.
 */
export function PipelineCanvas({ datasetId, nodes: fresh, edges }: { datasetId: string; nodes: PipelineNode[]; edges: FlowEdge[] }) {
  // The server does not know the theme and draws the canvas light. The first
  // render in the browser must match it (React keeps the server's HTML), so the
  // real theme is only applied once the page is live.
  const live = useSyncExternalStore(noSubscription, () => true, () => false);
  const { resolvedTheme } = useTheme();
  const colorMode = live && resolvedTheme === "dark" ? "dark" : "light";
  const { run, pending } = useAction();
  const [openId, setOpenId] = useState<string | null>(null);

  // The canvas keeps its own copy of the nodes so they can be dragged, and
  // takes the server's again whenever new ones arrive.
  const [nodes, setNodes, onNodesChange] = useNodesState(fresh);
  const [shown, setShown] = useState(fresh);
  if (shown !== fresh) {
    setShown(fresh);
    setNodes(fresh);
  }

  const stepsUrl = `/api/datasets/${datasetId}/steps`;

  async function addStep(type: string, after: string, before?: string, params?: StepParams) {
    const from = nodes.find((node) => node.id === after)!.position;
    let position = { x: from.x + COLUMN_WIDTH, y: from.y };
    const moved: Layout = {};
    if (before) {
      // Inserting on a link: the new node takes the place of the node after it,
      // and that node moves one column right with everything that follows it.
      position = nodes.find((node) => node.id === before)!.position;
      const pushed = new Set([before]);
      // A link's target follows its source. Repeat until no new node is found.
      for (let size = 0; size !== pushed.size; ) {
        size = pushed.size;
        for (const edge of edges) if (pushed.has(edge.source)) pushed.add(edge.target);
      }
      for (const node of nodes) if (pushed.has(node.id)) moved[node.id] = { x: node.position.x + COLUMN_WIDTH, y: node.position.y };
    } else {
      // Adding after a node: go down until the spot is free.
      const taken = (spot: { x: number; y: number }) => nodes.some((node) => Math.abs(node.position.x - spot.x) < COLUMN_WIDTH - 60 && Math.abs(node.position.y - spot.y) < ROW_HEIGHT - 30);
      while (taken(position)) position = { x: position.x, y: position.y + ROW_HEIGHT };
    }
    const response = await run(stepsUrl, "POST", { type, params: params ?? defaultParams(type), after, before, position, moved });
    if (response) setOpenId((await response.json()).id); // its panel opens as soon as the node arrives
  }

  const actions: PipelineActions = {
    datasetId,
    pending,
    open: setOpenId,
    addStep,
    removeStep: (stepId) => void run(`${stepsUrl}?stepId=${stepId}`, "DELETE"),
  };

  /** A link was drawn by hand: the target node now reads from the source node. */
  function connect({ source, target }: Connection) {
    if (source !== target) run(`/api/datasets/${datasetId}/connections`, "POST", { from: source, to: target });
  }

  /** Remember where nodes were dropped. Nothing has to be recomputed, so the page is not reloaded. */
  async function savePositions(moved: PipelineNode[]) {
    const body = JSON.stringify(Object.fromEntries(moved.map((node) => [node.id, node.position])));
    const response = await fetch(`/api/datasets/${datasetId}/layout`, { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => null);
    if (!response?.ok) toast.error("The new positions could not be saved");
  }

  const openNode = nodes.find((node) => node.id === openId) ?? null;
  const parentId = edges.find((edge) => edge.target === openId)?.source;

  return (
    <PipelineContext value={actions}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        colorMode={colorMode}
        fitView
        fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
        minZoom={0.2}
        onNodeClick={(_, node) => setOpenId(node.id)}
        onConnect={connect}
        onNodeDragStop={(_event, _node, dragged) => savePositions(dragged)}
        deleteKeyCode={null} // steps are removed with their own button, which asks the server
        edgesFocusable={false}
      >
        <Background gap={20} />
        {pending && (
          <Panel position="top-center" className="flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm shadow-sm">
            <LoaderCircle className="size-4 animate-spin" />
            Running the pipeline…
          </Panel>
        )}
        <Controls showInteractive={false} fitViewOptions={{ maxZoom: 1, padding: 0.15 }} />
        <MiniMap position="bottom-right" pannable zoomable className="max-sm:hidden" nodeColor={(node: PipelineNode) => MINIMAP_COLORS[node.data.status]} />
      </ReactFlow>
      <NodePanel node={openNode} parent={nodes.find((node) => node.id === parentId) ?? null} onClose={() => setOpenId(null)} />
    </PipelineContext>
  );
}
