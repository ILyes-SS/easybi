import { Activity, CircleCheck, CircleDashed, CircleOff, Copy, Equal, type LucideIcon } from "lucide-react";
import { FixButton } from "@/components/prepare/fix-button";
import type { Fix, Issue } from "@/lib/engine/types";

const ISSUE_ICONS: Record<Issue["kind"], LucideIcon> = {
  duplicates: Copy,
  missing: CircleDashed,
  outliers: Activity,
  empty_column: CircleOff,
  constant: Equal,
};

/** Plain-language list of the quality problems found in the data, each with its one-click fix (`after`, `onApply`: see `FixButton`). */
export function IssueList({ datasetId, issues, after, onApply }: { datasetId: string; issues: Issue[]; after?: string; onApply?: (fix: Fix) => void }) {
  if (issues.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm">
        <CircleCheck className="size-5 text-emerald-500" />
        No quality problems found. This data is ready to use.
      </p>
    );
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {issues.map((issue) => {
        const Icon = ISSUE_ICONS[issue.kind];
        return (
          <li key={`${issue.kind}-${issue.column}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <Icon className="size-4 shrink-0 text-amber-500" />
            <span className="min-w-0 flex-1 basis-60">{issue.message}</span>
            <FixButton datasetId={datasetId} fixes={issue.fixes} after={after} onApply={onApply} />
          </li>
        );
      })}
    </ul>
  );
}
