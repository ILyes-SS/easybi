import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ColumnCard } from "@/components/quality/column-card";
import { IssueList } from "@/components/quality/issue-list";
import { PreviewTable } from "@/components/quality/preview-table";
import { SummaryCards } from "@/components/quality/summary-cards";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { UserError } from "@/lib/errors";
import { getDatasetReport } from "@/lib/services/datasets";

/** Dataset page: the quality report of one imported file. */
export default function DatasetPage({ params }: PageProps<"/datasets/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        All datasets
      </Link>
      {/* The report needs the database and the engine, so it streams in after the page shell. */}
      <Suspense fallback={<ReportSkeleton />}>
        <Report params={params} />
      </Suspense>
    </div>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let result;
  try {
    result = await getDatasetReport(id);
  } catch (error) {
    // UserError messages are written for the user (e.g. "engine is not running"); show them as they are.
    if (!(error instanceof UserError)) throw error;
    return (
      <StateMessage icon={TriangleAlert} title="We could not analyse this dataset" tone="error">
        {error.message}
      </StateMessage>
    );
  }
  if (!result) notFound();
  const { dataset, report } = result;

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{dataset.name}</h1>
        <p className="text-sm text-muted-foreground">{dataset.fileName}</p>
      </header>
      <SummaryCards report={report} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Things to look at</h2>
        <IssueList issues={report.issues} />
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
        <PreviewTable report={report} />
      </section>
    </>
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
