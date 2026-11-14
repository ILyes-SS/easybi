"use client";

import { Background, Controls, type Edge, MiniMap, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useTheme } from "next-themes";
import type { PipelineNode } from "@/lib/pipeline/build-graph";
import { PipelineDataset, PipelineNodeView } from "./pipeline-node";

// Declared outside the component: React Flow wants the same object on every render.
const nodeTypes = { pipeline: PipelineNodeView };

/**
 * The pipeline of a dataset drawn as connected nodes (pan with the mouse,
 * zoom with the wheel, drag nodes to rearrange them).
 *
 * ponytail: node positions are computed, not saved. Dragged nodes go back to
 * their place when the pipeline changes. Store positions with each step when
 * free arrangement matters.
 */
export function PipelineCanvas({ datasetId, nodes, edges }: { datasetId: string; nodes: PipelineNode[]; edges: Edge[] }) {
  const colorMode = useTheme().resolvedTheme === "dark" ? "dark" : "light";
  return (
    <PipelineDataset value={datasetId}>
      <div className="h-[70vh] min-h-96 overflow-hidden rounded-xl border bg-muted/30">
        <ReactFlow
          // The canvas keeps its own copy of the nodes so they can be dragged. A new
          // `key` when the pipeline changes makes it start again from the fresh ones.
          key={nodes.map((node) => node.id).join("|")}
          defaultNodes={nodes}
          defaultEdges={edges}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{ style: { strokeWidth: 2 } }}
          colorMode={colorMode}
          fitView
          fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
          minZoom={0.2}
          nodesConnectable={false} // links are decided by the steps, not drawn by hand
          deleteKeyCode={null} // steps are removed with their own button, which asks the server
        >
          <Background gap={20} />
          <Controls showInteractive={false} />
          {/* Top right: the last column of nodes ends at the bottom right. */}
          <MiniMap position="top-right" pannable zoomable className="max-sm:hidden" />
        </ReactFlow>
      </div>
    </PipelineDataset>
  );
}
