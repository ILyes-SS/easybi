"use client";

import { BaseEdge, EdgeLabelRenderer, type EdgeProps, getBezierPath, getSmoothStepPath } from "@xyflow/react";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { FlowEdge } from "@/lib/pipeline/build-graph";
import { formatNumber } from "@/lib/format";
import { usePipeline } from "./pipeline-context";

/**
 * A link between two nodes. Green with a row count when data flowed through
 * it, grey and dashed when the node before it produced nothing. While the
 * mouse is on it, the row count gives way to its buttons: "+" inserts a step
 * in the middle of the link, the bin deletes the link.
 */
export function FlowEdgeView({ id, source, target, data, markerEnd, ...geometry }: EdgeProps<FlowEdge>) {
  const { openAdder, removeLink, pending } = usePipeline();
  const smallButton = "grid size-5 place-items-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";
  // A link that goes back to the left (a chain continued on the row below): a mirrored S. Out to the right,
  // back along the gap between the rows, in from the left. A plain curve would cut across both nodes in a Z.
  const back = geometry.targetX < geometry.sourceX;
  const [path, labelX, labelY] = back ? getSmoothStepPath({ ...geometry, borderRadius: 48, offset: 32 }) : getBezierPath(geometry);
  const flowed = data?.rows != null;
  const hasButtons = Boolean(data?.insertable || data?.removable);

  // The line and its label are drawn in two different layers, so the mouse going
  // from one to the other leaves one before entering the other: wait a moment before hiding.
  const [hovered, setHovered] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enter = () => {
    clearTimeout(leaving.current);
    setHovered(true);
  };
  const leave = () => {
    leaving.current = setTimeout(() => setHovered(false), 150);
  };
  const showButtons = hasButtons && hovered;

  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        style={{ strokeWidth: 2, stroke: flowed ? "var(--color-emerald-500)" : undefined, strokeDasharray: flowed ? undefined : "6 4" }}
      />
      {/* A wide invisible line on top: the mouse does not have to be exactly on the thin one. */}
      <path d={path} fill="none" stroke="transparent" strokeWidth={24} onMouseEnter={enter} onMouseLeave={leave} />
      <EdgeLabelRenderer>
        {/* Labels live outside the SVG, so they need their own position and must opt back in to mouse events. */}
        <div
          className="group nodrag nopan pointer-events-auto absolute grid rounded-full border bg-card px-2 py-0.5 text-xs shadow-sm"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          onMouseEnter={enter}
          onMouseLeave={leave}
        >
          {/* Both in the same cell of the grid: one shows, the other keeps its place. Keyboard focus shows the buttons too. */}
          <span
            className={`pointer-events-none [grid-area:1/1] text-center transition-opacity ${showButtons ? "opacity-0" : hasButtons ? "group-focus-within:opacity-0" : ""} ${flowed ? "font-medium text-emerald-700 tabular-nums dark:text-emerald-400" : "text-muted-foreground"}`}
          >
            {flowed ? `${formatNumber(data.rows!)} rows` : "no data"}
          </span>
          {hasButtons && (
            <span className={`flex items-center justify-center gap-1 [grid-area:1/1] transition-opacity ${showButtons ? "" : "pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100"}`}>
              {data?.insertable && (
                <button type="button" disabled={pending} aria-label="Insert a node here" title="Insert a node here" className={smallButton} onClick={() => openAdder({ after: source, before: target })}>
                  <Plus className="size-3.5" />
                </button>
              )}
              {data?.removable && (
                <button type="button" disabled={pending} aria-label="Delete this link" title="Delete this link" className={smallButton} onClick={() => removeLink({ id, source, target, data })}>
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
