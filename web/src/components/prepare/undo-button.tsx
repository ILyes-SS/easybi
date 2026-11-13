"use client";

import { LoaderCircle, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

/** Removes the most recent preparation step. */
export function UndoButton({ datasetId }: { datasetId: string }) {
  const { run, pending } = useAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(`/api/datasets/${datasetId}/steps`, "DELETE")}>
      {pending ? <LoaderCircle className="animate-spin" /> : <Undo2 />}
      Undo last step
    </Button>
  );
}
