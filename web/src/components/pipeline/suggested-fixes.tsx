"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { IssueList } from "@/components/quality/issue-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Issue } from "@/lib/engine/types";
import { usePipeline } from "./pipeline-context";

/** A place where fixes can be added: the end of a branch of the pipeline. */
export type BranchEnd = { id: string; title: string };

/**
 * The "Suggested fixes" button at the bottom of the canvas. It lists the
 * quality problems of the data at the end of the pipeline (of one branch, if
 * there are several). Applying a fix adds a step there, and the list is
 * computed again for what is left.
 */
export function SuggestedFixes({ ends }: { ends: BranchEnd[] }) {
  const [open, setOpen] = useState(false);
  // The branch being fixed. After a fix it is the new step, even before the canvas has shown it.
  const [target, setTarget] = useState<string | null>(null);
  const at = target ?? ends.at(-1)?.id;
  if (!at) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="rounded-full bg-card shadow-md" />}>
        <Lightbulb className="text-amber-500" />
        Suggested fixes
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Suggested fixes</DialogTitle>
          <DialogDescription>Problems found in the data at the end of the pipeline. A fix adds a step there.</DialogDescription>
        </DialogHeader>
        {ends.length > 1 && (
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">The pipeline has several branches. Look at the data after:</span>
            <select
              value={ends.some((end) => end.id === at) ? at : ""}
              onChange={(event) => setTarget(event.target.value)}
              className="h-8 rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            >
              {!ends.some((end) => end.id === at) && <option value="">The step just added</option>}
              {ends.map((end) => (
                <option key={end.id} value={end.id} className="bg-popover text-popover-foreground">
                  {end.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {/* A new key for each place looked at: the list starts again and loads that data's problems. */}
        {open && <Fixes key={at} at={at} onFixed={setTarget} />}
      </DialogContent>
    </Dialog>
  );
}

function Fixes({ at, onFixed }: { at: string; onFixed: (stepId: string) => void }) {
  const { datasetId, addStep } = usePipeline();
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let closed = false;
    fetch(`/api/datasets/${datasetId}/preview?step=${encodeURIComponent(at)}`)
      .then(async (response) => {
        const body = await response.json();
        if (closed) return;
        if (response.ok && body.output) setIssues(body.issues);
        else setError(body.error ?? "This branch has no data: one of its steps did not run. Fix it first.");
      })
      .catch(() => !closed && setError("The data could not be loaded."));
    return () => {
      closed = true;
    };
  }, [datasetId, at]);

  if (error) return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{error}</p>;
  if (!issues) return <Skeleton className="h-40 rounded-xl" />;
  return (
    <div className="max-h-[60vh] overflow-y-auto">
      <IssueList
        datasetId={datasetId}
        issues={issues}
        onApply={async (fix) => {
          // quiet: stay here instead of opening the new step's panel, to go on with the next fix.
          const stepId = await addStep(fix.step.type, at, undefined, fix.step.params, true);
          if (stepId) onFixed(stepId);
        }}
      />
    </div>
  );
}
