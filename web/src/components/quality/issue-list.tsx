import { Activity, CircleCheck, CircleDashed, CircleOff, Copy, Equal, type LucideIcon } from "lucide-react";
import type { Issue } from "@/lib/engine/types";

const ISSUE_ICONS: Record<Issue["kind"], LucideIcon> = {
  duplicates: Copy,
  missing: CircleDashed,
  outliers: Activity,
  empty_column: CircleOff,
  constant: Equal,
};

/** Plain-language list of the quality problems found in the data. */
export function IssueList({ issues }: { issues: Issue[] }) {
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
          <li key={`${issue.kind}-${issue.column}`} className="flex items-center gap-3 px-4 py-3 text-sm">
            <Icon className="size-4 shrink-0 text-amber-500" />
            {issue.message}
          </li>
        );
      })}
    </ul>
  );
}
