"use client";

import { BaseEdge, EdgeLabelRenderer, type EdgeProps, getBezierPath } from "@xyflow/react";
import { Plus } from "lucide-react";
import type { FlowEdge } from "@/lib/pipeline/build-graph";
import { formatNumber } from "@/lib/format";
import { AddStepMenu } from "./add-step-menu";
import { usePipeline } from "./pipeline-context";

/**
 * A link between two nodes. Green with a row count when data flowed through
 * it, grey and dashed when the node before it produced nothing. Its "+"
 * inserts a step in the middle of the link.
 */
export function FlowEdgeView({ source, target, data, markerEnd, ...geometry }: EdgeProps<FlowEdge>) {
  const { addStep, pending } = usePipeline();
  const [path, labelX, labelY] = getBezierPath(geometry);
  const flowed = data?.rows != null;

  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        style={{ strokeWidth: 2, stroke: flowed ? "var(--color-emerald-500)" : undefined, strokeDasharray: flowed ? undefined : "6 4" }}
      />
      <EdgeLabelRenderer>
        {/* Labels live outside the SVG, so they need their own position and must opt back in to mouse events. */}
        <div
          className="nodrag nopan pointer-events-auto absolute flex items-center gap-1 rounded-full border bg-card py-0.5 pr-0.5 pl-2 text-xs shadow-sm"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
        >
          <span className={flowed ? "font-medium text-emerald-700 tabular-nums dark:text-emerald-400" : "text-muted-foreground"}>
            {flowed ? `${formatNumber(data.rows!)} rows` : "no data"}
          </span>
          {data?.insertable ? (
            <AddStepMenu
              onPick={(type) => addStep(type, source, target)}
              trigger={
                <button
                  type="button"
                  disabled={pending}
                  aria-label="Insert a step here"
                  title="Insert a step here"
                  className="grid size-5 place-items-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                >
                  <Plus className="size-3.5" />
                </button>
              }
            />
          ) : (
            <span className="w-1.5" />
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
