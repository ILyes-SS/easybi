"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { BrainCircuit, CircleAlert, CircleCheck, CircleSlash, FileSpreadsheet, FolderInput, LayoutDashboard, LoaderCircle, type LucideIcon, Plus, Settings2, X } from "lucide-react";
import type { NodeStatus, PipelineNode } from "@/lib/pipeline/build-graph";
import { STEP_TYPES } from "@/lib/pipeline/step-types";
import { FILE } from "@/lib/pipeline/steps";
import { cn } from "@/lib/utils";
import { load, reportUrl } from "./load";
import { usePipeline } from "./pipeline-context";

/** How each status looks. The icon differs too, so the meaning never depends on colour alone. */
export const STATUS_META: Record<NodeStatus, { icon: LucideIcon; label: string; text: string; card: string }> = {
  ok: { icon: CircleCheck, label: "Ran successfully", text: "text-emerald-600 dark:text-emerald-400", card: "border-emerald-500/70" },
  error: { icon: CircleAlert, label: "Failed", text: "text-red-600 dark:text-red-400", card: "border-red-500 bg-red-50 dark:bg-red-950/40" },
  skipped: { icon: CircleSlash, label: "Did not run", text: "text-muted-foreground", card: "border-dashed opacity-80" },
};

/** Icon and colour of the kinds of node that are not steps (steps take the icon of their type). */
const KIND_META = {
  source: { icon: FileSpreadsheet, tint: "text-foreground" },
  dashboard: { icon: LayoutDashboard, tint: "text-violet-600 dark:text-violet-400" },
  model: { icon: BrainCircuit, tint: "text-sky-600 dark:text-sky-400" },
  external: { icon: FolderInput, tint: "text-foreground" },
};

// React Flow drags a node when it is grabbed anywhere; "nodrag" marks the parts that must stay clickable.
const clickable = "nodrag nopan";
// A click on a button inside a node must not also open the node's panel.
const stop = (event: React.MouseEvent) => event.stopPropagation();

/**
 * A node of the pipeline canvas, drawn like n8n's: a square with the icon of
 * what it does, its name underneath. The file, where everything starts, is
 * rounded on the left. Clicking it opens its panel (handled by the canvas).
 */
export function PipelineNodeView({ id, data }: NodeProps<PipelineNode>) {
  const { datasetId, openAdder, removeStep, pending } = usePipeline();
  const status = STATUS_META[data.status];
  const StatusIcon = status.icon;
  const Icon = data.kind === "step" ? (STEP_TYPES[data.type]?.icon ?? Settings2) : KIND_META[data.kind].icon;
  const tint = data.kind === "step" ? (STEP_TYPES[data.type]?.color ?? "text-primary") : KIND_META[data.kind].tint;
  // The file and the steps produce data, so other nodes can read from them.
  const producesData = data.kind === "source" || data.kind === "step";
  const isMerge = data.kind === "step" && data.type === "merge";
  // The file, and the file nodes, are where data starts: rounded on the left, nothing comes in.
  const isFile = data.kind === "source" || (data.kind === "step" && data.type === FILE);
  const shape = isFile ? "rounded-l-[2rem] rounded-r-xl" : "rounded-xl";

  return (
    // The root is the square only: React Flow measures it, so the links attach to its middle.
    <div
      className="group relative size-16 cursor-pointer"
      title={data.error ? `${data.title}\n${data.error}` : data.title}
      // The file's quality report takes a moment to compute: start as soon as the mouse is on its node.
      onMouseEnter={() => isFile && data.status === "ok" && load(reportUrl(datasetId, data.at)).catch(() => {})}
    >
      <div className={cn("grid size-full place-items-center border-2 bg-card shadow-sm transition-shadow group-hover:shadow-md", shape, status.card)}>
        <Icon className={`size-7 ${tint}`} />
        {data.adding || data.running ? (
          <LoaderCircle className="absolute right-1 bottom-1 size-3.5 animate-spin text-muted-foreground" aria-label="Running" />
        ) : (
          <StatusIcon className={`absolute right-1 bottom-1 size-3.5 ${status.text}`} aria-label={status.label} />
        )}
      </div>

      {/* The dots where links attach: left = what comes in, right = what goes out. A model keeps the data it was trained on. */}
      {!isFile && data.kind !== "external" && (
        <Handle type="target" position={Position.Left} isConnectable={data.kind !== "model"} className="!size-3" style={isMerge ? { top: "30%" } : undefined} />
      )}
      {/* A merge step has a second input, lower down: the table it merges with. */}
      {isMerge && <Handle id="other" type="target" position={Position.Left} className="!size-3 !bg-violet-500" style={{ top: "70%" }} title="The data to merge with" />}
      {/* Another dataset only feeds its merge step: its link is set in that step's settings, not drawn. */}
      {(producesData || data.kind === "external") && <Handle type="source" position={Position.Right} isConnectable={producesData} className="!size-3" />}

      {/* The name under the square: cut to two lines, whole while the mouse is on the node. */}
      <div className="pointer-events-none absolute top-full left-1/2 mt-1.5 w-40 -translate-x-1/2 text-center">
        {/* The name takes the mouse too (the rest of the label lets clicks through to the canvas). */}
        <p title={data.title} className="pointer-events-auto mx-auto line-clamp-2 w-fit max-w-full rounded bg-background/80 px-1 text-xs leading-tight font-medium group-hover:relative group-hover:z-10 group-hover:line-clamp-none">
          {data.title}
        </p>
        <p className={`line-clamp-2 text-[11px] leading-tight ${data.error && !data.running ? status.text : "text-muted-foreground"}`}>{data.running ? data.subtitle : (data.error ?? data.subtitle)}</p>
      </div>

      {data.kind === "step" && (
        <button
          type="button"
          aria-label={`Remove the step: ${data.title}`}
          title="Remove this step"
          disabled={pending}
          onClick={(event) => {
            stop(event);
            removeStep(id);
          }}
          className={`${clickable} absolute -top-2.5 -right-2.5 grid size-5 place-items-center rounded-full border bg-card opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:bg-muted focus-visible:opacity-100 disabled:opacity-50`}
        >
          {pending ? <LoaderCircle className="size-3 animate-spin" /> : <X className="size-3" />}
        </button>
      )}

      {producesData && (
        // A "+" at the end of a short line after the output dot. The padding bridges the gap, so the mouse can reach it without leaving the node.
        <div className={`${clickable} absolute top-1/2 left-full flex -translate-y-1/2 items-center pl-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100`} onClick={stop}>
          <span className="h-px w-5 bg-muted-foreground/60" />
          <button
            type="button"
            aria-label={`Add a node after: ${data.title}`}
            title="Add a node after this one"
            disabled={pending}
            onClick={() => openAdder({ after: id })}
            className="grid size-6 place-items-center rounded-md border bg-card shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
