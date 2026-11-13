import { Braces, FileSpreadsheet, FileText, Inbox } from "lucide-react";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { listDatasets } from "@/lib/db/datasets";
import { formatBytes, formatNumber } from "@/lib/format";

/** Icon matching the file type. */
function fileIcon(fileName: string) {
  if (fileName.endsWith(".json")) return Braces;
  return /\.xlsx?$/.test(fileName) ? FileSpreadsheet : FileText;
}

/** Grid of imported datasets (loaded on the server). */
export async function DatasetList() {
  const datasets = await listDatasets();
  if (datasets.length === 0) {
    return (
      <StateMessage icon={Inbox} title="No datasets yet">
        Import your first file above to see its quality report.
      </StateMessage>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {datasets.map((dataset) => {
        const Icon = fileIcon(dataset.fileName);
        const columnCount = (dataset.columns as unknown[]).length;
        return (
          <li key={dataset.id} className="relative rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                {/* The ::after of the link covers the whole card, making all of it clickable. */}
                <Link href={`/datasets/${dataset.id}`} className="block truncate font-medium after:absolute after:inset-0">
                  {dataset.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {formatNumber(dataset.rowCount)} rows · {columnCount} columns
                </p>
              </div>
              <div className="relative z-1">
                <DeleteButton url={`/api/datasets/${dataset.id}`} name={dataset.name} />
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {formatBytes(dataset.sizeBytes)} · imported{" "}
              {dataset.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Placeholder shown while the list loads. */
export function DatasetListSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((key) => (
        <Skeleton key={key} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
