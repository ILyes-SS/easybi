"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { BrainCircuit, CircleAlert, CircleCheck, CircleSlash, FileSpreadsheet, FolderInput, LayoutDashboard, LoaderCircle, type LucideIcon, Plus, Settings2, X } from "lucide-react";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { NodeStatus, PipelineNode } from "@/lib/pipeline/build-graph";
import { STEP_TYPES } from "@/lib/pipeline/step-types";
import { AddStepMenu } from "./add-step-menu";
import { load, reportUrl } from "./load";
import { usePipeline } from "./pipeline-context";

/** How each status looks. The icon differs too, so the meaning never depends on colour alone. */
export const STATUS_META: Record<NodeStatus, { icon: LucideIcon; label: string; text: string; card: string }> = {
  ok: { icon: CircleCheck, label: "Ran successfully", text: "text-emerald-600 dark:text-emerald-400", card: "border-emerald-500/70" },
  error: { icon: CircleAlert, label: "Failed", text: "text-red-600 dark:text-red-400", card: "border-red-500 bg-red-50 dark:bg-red-950/40" },
  skipped: { icon: CircleSlash, label: "Did not run", text: "text-muted-foreground", card: "border-dashed opacity-80" },
};

/** Icon and tint of the kinds of node that are not steps (steps take the icon of their type). */
const KIND_META = {
  source: { icon: FileSpreadsheet, tint: "bg-foreground/10 text-foreground" },
  dashboard: { icon: LayoutDashboard, tint: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
  model: { icon: BrainCircuit, tint: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  external: { icon: FolderInput, tint: "bg-foreground/10 text-foreground" },
};

// React Flow drags a node when it is grabbed anywhere; "nodrag" marks the parts that must stay clickable.
const clickable = "nodrag nopan";
// A click on a button inside a node must not also open the node's panel.
const stop = (event: React.MouseEvent) => event.stopPropagation();

/** A node of the pipeline canvas. Clicking it opens its panel (handled by the canvas). */
export function PipelineNodeView({ id, data }: NodeProps<PipelineNode>) {
  const { datasetId, addStep, removeStep, addDashboard, trainModel, pending } = usePipeline();
  const status = STATUS_META[data.status];
  const StatusIcon = status.icon;
  const Icon = data.kind === "step" ? (STEP_TYPES[data.type]?.icon ?? Settings2) : KIND_META[data.kind].icon;
  const tint = data.kind === "step" ? "bg-primary/10 text-primary" : KIND_META[data.kind].tint;
  // The file and the steps produce data, so other nodes can read from them.
  const producesData = data.kind === "source" || data.kind === "step";
  const isMerge = data.kind === "step" && data.type === "merge";

  return (
    <div
      className={`group relative w-64 cursor-pointer rounded-xl border-2 bg-card p-3 text-sm shadow-sm transition-shadow hover:shadow-md ${status.card}`}
      // The file's quality report takes a moment to compute: start as soon as the mouse is on its node.
      onMouseEnter={() => data.kind === "source" && load(reportUrl(datasetId)).catch(() => {})}
    >
      {/* The dots where links attach: left = what comes in, right = what goes out. A model keeps the data it was trained on. */}
      {data.kind !== "source" && data.kind !== "external" && (
        <Handle type="target" position={Position.Left} isConnectable={data.kind !== "model"} className="!size-3" style={isMerge ? { top: "30%" } : undefined} />
      )}
      {/* A merge step has a second input, lower down: the table it merges with. */}
      {isMerge && <Handle id="other" type="target" position={Position.Left} className="!size-3 !bg-violet-500" style={{ top: "70%" }} title="The data to merge with" />}
      {/* Another dataset only feeds its merge step: its link is set in that step's settings, not drawn. */}
      {(producesData || data.kind === "external") && <Handle type="source" position={Position.Right} isConnectable={producesData} className="!size-3" />}

      <div className="flex items-start gap-2.5">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tint}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          {/* Up to two lines: step names such as 'Fill missing values in "Région"' are long. */}
          <p className="line-clamp-2 leading-snug font-medium" title={data.title}>
            {data.title}
          </p>
          {data.error ? (
            <p className={`line-clamp-3 text-xs ${status.text}`} title={data.error}>
              {data.error}
            </p>
          ) : (
            <p className="truncate text-xs text-muted-foreground">{data.subtitle}</p>
          )}
        </div>
        <StatusIcon className={`size-4 shrink-0 ${status.text}`} aria-label={status.label} />
      </div>

      {data.kind === "step" && (
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Remove the step: ${data.title}`}
          disabled={pending}
          onClick={(event) => {
            stop(event);
            removeStep(id);
          }}
          className={`${clickable} absolute -top-3 -right-3 rounded-full bg-card opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100`}
        >
          {pending ? <LoaderCircle className="animate-spin" /> : <X />}
        </Button>
      )}

      {producesData && (
        // Sits just under the node. The padding bridges the gap, so the mouse can reach it without leaving the node.
        <div className={`${clickable} absolute top-full left-1/2 -translate-x-1/2 pt-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100`} onClick={stop}>
          <AddStepMenu
            onPick={(type) => addStep(type, id)}
            extra={
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Build on this data</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => addDashboard(id)} className="gap-2.5">
                    <LayoutDashboard className="size-4 text-violet-600 dark:text-violet-400" />
                    Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => trainModel(id)} className="gap-2.5">
                    <BrainCircuit className="size-4 text-sky-600 dark:text-sky-400" />
                    Prediction model
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            }
            trigger={
              <Button variant="outline" size="xs" disabled={pending} className="rounded-full bg-card shadow-sm">
                <Plus />
                Add after
              </Button>
            }
          />
        </div>
      )}
    </div>
  );
}
