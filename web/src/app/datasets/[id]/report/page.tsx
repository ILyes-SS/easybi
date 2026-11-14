import { ArrowLeft, Download, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ColumnCard } from "@/components/quality/column-card";
import { IssueList } from "@/components/quality/issue-list";
import { PreviewTable } from "@/components/quality/preview-table";
import { SummaryCards } from "@/components/quality/summary-cards";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UserError } from "@/lib/errors";
import { SOURCE } from "@/lib/pipeline/steps";
import { getDatasetReport } from "@/lib/services/datasets";

/**
 * Quality report of a dataset's data as it comes out of one step of its
 * pipeline (?step=, by default the end of the pipeline).
 */
export default function ReportPage({ params, searchParams }: PageProps<"/datasets/[id]/report">) {
  return (
    // The report needs the database and the engine, so it streams in after the page shell.
    <Suspense fallback={<ReportSkeleton />}>
      <Report params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Report({ params, searchParams }: Pick<PageProps<"/datasets/[id]/report">, "params" | "searchParams">) {
  const { id } = await params;
  const { step } = await searchParams;
  const at = typeof step === "string" ? step : undefined;
  const back = (
    <Link href={`/datasets/${id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" />
      Back to the pipeline
    </Link>
  );
  let result;
  try {
    result = await getDatasetReport(id, at);
  } catch (error) {
    // UserError messages are written for the user (e.g. "engine is not running"); show them as they are.
    if (!(error instanceof UserError)) throw error;
    return (
      <div className="space-y-6">
        {back}
        <StateMessage icon={TriangleAlert} title="We could not analyse this data" tone="error">
          {error.message}
        </StateMessage>
      </div>
    );
  }
  if (!result) notFound();
  const { dataset, report } = result;
  // The last step that ran is the one this report describes (none = the raw file).
  const reported = report.stepLog.at(-1);
  const exportUrl = `/api/datasets/${dataset.id}/export?${at ? `step=${encodeURIComponent(at)}&` : ""}format=`;

  return (
    <div className="space-y-6">
      {back}
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{dataset.name}</h1>
          <p className="text-sm text-muted-foreground">
            Quality report of {reported ? `the data after the step "${reported.label}"` : `the file ${dataset.fileName}, before any step`}
          </p>
        </div>
        {/* Plain download links: the browser handles the file, no JavaScript needed. */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Download this data</span>
          <a href={`${exportUrl}csv`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download />
            CSV
          </a>
          <a href={`${exportUrl}xlsx`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download />
            Excel
          </a>
        </div>
      </header>
      <SummaryCards report={report} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Things to look at</h2>
        {/* A fix becomes a new step of the pipeline, right after the step this report describes. */}
        <IssueList datasetId={dataset.id} issues={report.issues} after={reported?.id ?? SOURCE} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Columns</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {report.columns.map((column) => (
            <ColumnCard key={column.name} column={column} rows={report.rows} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Data preview</h2>
        <PreviewTable columns={report.columns} rows={report.preview} total={report.rows} />
      </section>
    </div>
  );
}

/** Placeholder with the same layout as the report, shown while it loads. */
function ReportSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
