"use client";

import { ChevronDown, LoaderCircle, Wand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Fix } from "@/lib/engine/types";
import { useAction } from "@/lib/use-action";

/**
 * One-click fix for a quality issue. The main button applies the recommended
 * fix; the arrow next to it lists the alternatives when there are any.
 * The fix becomes a new step reading from the step `after`. The pipeline
 * canvas passes `onApply` instead, to add the step itself (and place its node).
 */
export function FixButton({ datasetId, fixes, after, onApply }: { datasetId: string; fixes: Fix[]; after?: string; onApply?: (fix: Fix) => void }) {
  const { run, pending } = useAction();
  const [recommended, ...alternatives] = fixes;
  const apply = (fix: Fix) => (onApply ? onApply(fix) : run(`/api/datasets/${datasetId}/steps`, "POST", { ...fix.step, after, strict: true }));

  return (
    <div className="flex shrink-0">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => apply(recommended)}
        className={alternatives.length ? "rounded-r-none" : ""}
      >
        {pending ? <LoaderCircle className="animate-spin" /> : <Wand />}
        {recommended.label}
      </Button>
      {alternatives.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button size="sm" variant="outline" disabled={pending} aria-label="Other ways to fix this" className="-ml-px rounded-l-none px-1.5" />}
          >
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            {alternatives.map((fix) => (
              <DropdownMenuItem key={fix.label} onClick={() => apply(fix)}>
                {fix.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
