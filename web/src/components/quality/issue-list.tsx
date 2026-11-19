"use client";

import { Activity, CircleCheck, CircleDashed, CircleOff, Copy, Equal, LoaderCircle, type LucideIcon, SpellCheck, WandSparkles, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { FixButton } from "@/components/prepare/fix-button";
import { Button } from "@/components/ui/button";
import type { Fix, Issue } from "@/lib/engine/types";
import { ALSO_COLUMNS, STEP_TYPES } from "@/lib/pipeline/step-types";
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
 * The steps that apply these fixes, in a row. Fixes of the same kind (every replacement, every
 * filling of missing values...) go into one step: the first one, the others as its extra columns
 * (on the same column or not), so each kind makes one node. Removed columns go last: another
 * fix may still need them.
 */
export function chainOf(fixes: Fix[]): Fix["step"][] {
  const groups = new Map<string, Fix["step"][]>();
  for (const { step } of fixes) {
    // A step without a column (remove duplicates) has nothing to add to: it stays on its own.
    const key = mergeable(step.type) ? step.type : `${step.type}:${groups.size}`;
    groups.set(key, [...(groups.get(key) ?? []), step]);
  }
  const chain = [...groups.values()].map(([first, ...others]) => (others.length ? { ...first, params: { ...first.params, [ALSO_COLUMNS]: others.map((other) => other.params) } } : first));
  return [...chain.filter((step) => step.type !== "drop_column"), ...chain.filter((step) => step.type === "drop_column")];
}

/** Whether a kind of step can do more than one column (`ALSO_COLUMNS`), so similar fixes can share its node. */
export const mergeable = (type: string) => STEP_TYPES[type]?.fields.some((field) => field.name === ALSO_COLUMNS) ?? false;

// Removed suggestions, per workflow. A suggestion is known by its kind, its column and its fixes,
// not by its message: that one holds counts, which change with every step.
// ponytail: kept in this browser only (localStorage); in the database if they must follow the user.
const removedKey = (datasetId: string) => `removed-suggestions:${datasetId}`;
const suggestionKey = (issue: Issue) => [issue.kind, issue.column ?? "", ...issue.fixes.map((fix) => fix.label).sort()].join("|");
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
function readRemoved(datasetId: string): string {
  try {
    return localStorage.getItem(removedKey(datasetId)) ?? "[]";
  } catch {
    return "[]"; // storage blocked (private window...): nothing was removed
  }
}

function parseList(raw: string): string[] {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return []; // something else wrote there
  }
}

/** The suggestions removed from a workflow, and a function to change that list. */
export function useRemovedSuggestions(datasetId: string): [(issue: Issue) => boolean, (issues: Issue[], removed: boolean) => void] {
  const raw = useSyncExternalStore(subscribe, () => readRemoved(datasetId), () => "[]");
  const keys = parseList(raw);
  const change = (issues: Issue[], removed: boolean) => {
    const changed = issues.map(suggestionKey);
    const next = removed ? [...keys, ...changed] : keys.filter((key) => !changed.includes(key));
    try {
      localStorage.setItem(removedKey(datasetId), JSON.stringify(next));
    } catch {
      // not kept: the suggestion comes back on the next visit
    }
    listeners.forEach((listener) => listener());
  };
  return [(issue) => keys.includes(suggestionKey(issue)), change];
}

/**
 * Plain-language list of the quality problems found in the data, each with its one-click fix (`after`, `onApply`: see `FixButton`).
 * "Apply all" adds the recommended fix of every problem, one step after the other, except the
 * ones left for the user to check (values only spelled alike: "Mali" and "Malawi" are not the same);
 * the pipeline canvas passes `onApplyAll` to add them itself.
 */
export function IssueList({ datasetId, issues: all, after, onApply, onApplyAll }: { datasetId: string; issues: Issue[]; after?: string; onApply?: (fix: Fix) => void; onApplyAll?: (chain: Fix["step"][]) => void }) {
  const { run, pending } = useAction();
  const [isRemoved, setRemoved] = useRemovedSuggestions(datasetId);
  const issues = all.filter((issue) => !isRemoved(issue));
  const removed = all.filter(isRemoved);
  const bringBack = removed.length > 0 && (
    <button type="button" className="justify-self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground" onClick={() => setRemoved(removed, false)}>
      Show the {removed.length} suggestion{removed.length === 1 ? "" : "s"} you removed
    </button>
  );
  if (issues.length === 0 && removed.length > 0) return <div className="grid">{bringBack}</div>;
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
              <Button variant="ghost" size="icon-sm" className="-mr-2 text-muted-foreground" aria-label="Remove this suggestion" title="Remove this suggestion" onClick={() => setRemoved([issue], true)}>
                <X />
              </Button>
            </li>
          );
        })}
      </ul>
      {bringBack}
    </div>
  );
}
