"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { BrainCircuit, Download, FileSpreadsheet, LayoutDashboard, LoaderCircle, Plus, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { createContext, useContext } from "react";
import { NewDashboardButton } from "@/components/dashboard/new-dashboard-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PipelineNode } from "@/lib/pipeline/build-graph";
import { useAction } from "@/lib/use-action";

/** The dataset the canvas belongs to, so nodes can call its API without it being copied into every node. */
export const PipelineDataset = createContext("");

const OUTPUT_ICONS = { dashboard: LayoutDashboard, model: BrainCircuit, predict: TrendingUp, export: Download };
const cardClass = "w-60 rounded-xl border bg-card p-3 text-sm shadow-sm";
// React Flow drags a node when it is grabbed anywhere; "nodrag" marks the parts that must stay clickable.
const clickable = "nodrag nopan";

/** The icon, title and second line shared by most nodes. */
function NodeBody(props: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{props.icon}</span>
      <div className="min-w-0">
        {/* Up to two lines: step names such as 'Fill missing values in "Région"' are long. */}
        <p className="line-clamp-2 leading-snug font-medium" title={props.title}>
          {props.title}
        </p>
        <p className="truncate text-xs text-muted-foreground">{props.subtitle}</p>
      </div>
    </div>
  );
}

/** A node of the pipeline canvas. `data.kind` decides what it shows and does. */
export function PipelineNodeView({ data }: NodeProps<PipelineNode>) {
  const datasetId = useContext(PipelineDataset);
  const { run, pending } = useAction();
  const stepsUrl = `/api/datasets/${datasetId}/steps`;
  // Small dots where links attach: on the left for what comes in, on the right for what goes out.
  const input = <Handle type="target" position={Position.Left} isConnectable={false} />;
  const output = <Handle type="source" position={Position.Right} isConnectable={false} />;

  if (data.kind === "source") {
    return (
      <div className={cardClass}>
        <NodeBody icon={<FileSpreadsheet className="size-4" />} title={data.title} subtitle={`Your file · ${data.subtitle}`} />
        {output}
      </div>
    );
  }

  if (data.kind === "step") {
    return (
      <div className={`group relative ${cardClass}`}>
        {input}
        <NodeBody icon={<span className="text-sm font-semibold">{data.number}</span>} title={data.title} subtitle={data.subtitle} />
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Remove step ${data.number}: ${data.title}`}
          disabled={pending}
          onClick={() => run(`${stepsUrl}?stepId=${data.stepId}`, "DELETE")}
          className={`${clickable} absolute -top-2.5 -right-2.5 rounded-full bg-card opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100`}
        >
          {pending ? <LoaderCircle className="animate-spin" /> : <X />}
        </Button>
        {output}
      </div>
    );
  }

  if (data.kind === "add") {
    return (
      <div className="w-60">
        {input}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" disabled={pending || data.suggestions.length === 0} className={`${clickable} h-auto w-full justify-start gap-2.5 rounded-xl border-dashed p-3`} />}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            </span>
            <span className="text-left">
              <span className="block font-medium">Add a step</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {data.suggestions.length ? `${data.suggestions.length} issues can be fixed` : "No issue left to fix"}
              </span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 w-80">
            {data.suggestions.map((suggestion) => (
              <DropdownMenuGroup key={suggestion.issue}>
                <DropdownMenuLabel className="whitespace-normal">{suggestion.issue}</DropdownMenuLabel>
                {suggestion.fixes.map((fix) => (
                  <DropdownMenuItem key={fix.label} onClick={() => run(stepsUrl, "POST", fix.step)}>
                    {fix.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  if (data.kind === "new-dashboard") {
    return (
      <div className={`flex w-60 justify-start ${clickable}`}>
        {input}
        <NewDashboardButton datasetId={datasetId} />
      </div>
    );
  }

  const Icon = OUTPUT_ICONS[data.icon];
  const body = <NodeBody icon={<Icon className="size-4" />} title={data.title} subtitle={data.subtitle} />;
  const linkClass = `${clickable} block ${cardClass} transition-colors hover:border-primary`;
  return (
    <>
      {input}
      {data.download ? (
        <a href={data.href} download className={linkClass}>
          {body}
        </a>
      ) : (
        <Link href={data.href} className={linkClass}>
          {body}
        </Link>
      )}
    </>
  );
}
