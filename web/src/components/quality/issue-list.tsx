"use client";

import { Activity, CircleCheck, CircleDashed, CircleOff, Copy, Equal, LoaderCircle, type LucideIcon, SpellCheck, WandSparkles } from "lucide-react";
import { FixButton } from "@/components/prepare/fix-button";
import { Button } from "@/components/ui/button";
import type { Fix, Issue } from "@/lib/engine/types";
import { ALSO_COLUMNS } from "@/lib/pipeline/step-types";
import { useAction } from "@/lib/use-action";

const ISSUE_ICONS: Record<Issue["kind"], LucideIcon> = {
  duplicates: Copy,
  missing: CircleDashed,
  outliers: Activity,
  empty_column: CircleOff,
  constant: Equal,
  similar: SpellCheck,
};

/**
 * The steps that apply these fixes, in a row. Every replacement goes into one step: the first
 * one, the others as its extra columns (on the same column or not), so look-alike values make one node.
 */
export function chainOf(fixes: Fix[]): Fix["step"][] {
  const replacements = fixes.filter((fix) => fix.step.type === "replace_values");
  return fixes.flatMap((fix) => {
    if (fix.step.type !== "replace_values" || replacements.length < 2) return [fix.step];
    if (fix !== replacements[0]) return [];
    return [{ ...fix.step, params: { ...fix.step.params, [ALSO_COLUMNS]: replacements.slice(1).map((other) => other.step.params) } }];
  });
}

/**
 * Plain-language list of the quality problems found in the data, each with its one-click fix (`after`, `onApply`: see `FixButton`).
 * "Apply all" adds the recommended fix of every problem, one step after the other, except the
 * ones left for the user to check (values only spelled alike: "Mali" and "Malawi" are not the same);
 * the pipeline canvas passes `onApplyAll` to add them itself.
 */
export function IssueList({ datasetId, issues, after, onApply, onApplyAll }: { datasetId: string; issues: Issue[]; after?: string; onApply?: (fix: Fix) => void; onApplyAll?: (chain: Fix["step"][]) => void }) {
  const { run, pending } = useAction();
  if (issues.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm">
        <CircleCheck className="size-5 text-emerald-500" />
        No quality problems found. This data is ready to use.
      </p>
    );
  }
  const recommended = issues.filter((issue) => !issue.check).map((issue) => issue.fixes[0]);
  const toCheck = issues.length - recommended.length;
  const applyAll = () => (onApplyAll ? onApplyAll(chainOf(recommended)) : run(`/api/datasets/${datasetId}/steps`, "POST", { chain: chainOf(recommended), after, strict: true }));
  return (
    <div className="grid gap-2">
      {recommended.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button size="sm" disabled={pending} onClick={applyAll}>
            {pending ? <LoaderCircle className="animate-spin" /> : <WandSparkles />}
            Apply all {recommended.length} suggested fixes
          </Button>
          {toCheck > 0 && <span className="text-xs text-muted-foreground">Values only spelled alike are left for you to check.</span>}
        </div>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {issues.map((issue) => {
          const Icon = ISSUE_ICONS[issue.kind];
          return (
            // A column can have several groups of look-alike values: the message tells them apart.
            <li key={`${issue.kind}-${issue.column}-${issue.message}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <Icon className="size-4 shrink-0 text-amber-500" />
              <span className="min-w-0 flex-1 basis-60">{issue.message}</span>
              <FixButton datasetId={datasetId} fixes={issue.fixes} after={after} onApply={onApply} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
