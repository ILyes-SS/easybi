import { Braces, Database, FileSpreadsheet, FileText, Folder, Inbox, Workflow } from "lucide-react";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { listDatasets } from "@/lib/db/datasets";
import { formatBytes, formatNumber } from "@/lib/format";
import { FolderMenu } from "./folder-menu";

/** Icon matching the file type. */
function fileIcon(fileName: string) {
  if (fileName.endsWith(".json")) return Braces;
  if (fileName.endsWith(".sql")) return Database;
  return /\.xlsx?$/.test(fileName) ? FileSpreadsheet : FileText;
}

/** Imported datasets (loaded on the server): those without a folder first, then one section per folder. */
export async function DatasetList() {
  const datasets = await listDatasets();
  if (datasets.length === 0) {
    return (
      <StateMessage icon={Inbox} title="No datasets yet">
        Import your first file above to open its pipeline.
      </StateMessage>
    );
  }
  const folders = [...new Set(datasets.flatMap((dataset) => (dataset.folder ? [dataset.folder] : [])))].sort();
  return (
    <div className="space-y-6">
      {[null, ...folders].map((folder) => {
        const inside = datasets.filter((dataset) => dataset.folder === folder);
        if (inside.length === 0) return null;
        return (
          <section key={folder ?? ""} className="space-y-3">
            {folder && (
              <h3 className="flex items-center gap-2 font-medium">
                <Folder className="size-4 text-primary" />
                {folder}
                <span className="text-sm font-normal text-muted-foreground">{inside.length}</span>
              </h3>
            )}
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {inside.map((dataset) => {
        const Icon = dataset.storageKey ? fileIcon(dataset.fileName) : Workflow;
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
                  {dataset.storageKey ? `${formatNumber(dataset.rowCount)} rows · ${columnCount} columns` : "No file yet"}
                </p>
              </div>
              <div className="relative z-1 flex">
                <FolderMenu datasetId={dataset.id} name={dataset.name} folder={dataset.folder} folders={folders} />
                <DeleteButton url={`/api/datasets/${dataset.id}`} name={dataset.name} />
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {dataset.storageKey ? `${formatBytes(dataset.sizeBytes)} · imported` : "Empty workflow · created"}{" "}
              {dataset.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </li>
        );
      })}
    </ul>
          </section>
        );
      })}
    </div>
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
