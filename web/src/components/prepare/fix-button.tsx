"use client";

import { ChevronDown, LoaderCircle, Wand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Fix } from "@/lib/engine/types";
import { useAction } from "@/lib/use-action";

/**
 * One-click fix for a quality issue. The main button applies the recommended
 * fix; the arrow next to it lists the alternatives when there are any.
 */
export function FixButton({ datasetId, fixes }: { datasetId: string; fixes: Fix[] }) {
  const { run, pending } = useAction();
  const [recommended, ...alternatives] = fixes;
  const apply = (fix: Fix) => run(`/api/datasets/${datasetId}/steps`, "POST", fix.step);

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
