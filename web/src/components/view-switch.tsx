import { FileSearch, Workflow } from "lucide-react";
import Link from "next/link";

/**
 * The button that switches between the two views of a workflow, always at the
 * bottom of the screen: the canvas of nodes, and the standard view (the data
 * and its quality report on one page).
 */
export function ViewSwitch({ datasetId, to }: { datasetId: string; to: "canvas" | "standard" }) {
  const Icon = to === "canvas" ? Workflow : FileSearch;
  return (
    <Link
      href={to === "canvas" ? `/datasets/${datasetId}` : `/datasets/${datasetId}/report`}
      className="fixed bottom-6 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium shadow-lg transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none print:hidden"
    >
      <Icon className="size-4" />
      {to === "canvas" ? "Canvas view" : "Standard view"}
    </Link>
  );
}
