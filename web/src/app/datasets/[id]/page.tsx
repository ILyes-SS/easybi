import { ArrowLeft, BrainCircuit, Download, LayoutDashboard, TriangleAlert, Workflow } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewDashboardButton } from "@/components/dashboard/new-dashboard-button";
import { StepList } from "@/components/prepare/step-list";
import { ColumnCard } from "@/components/quality/column-card";
import { IssueList } from "@/components/quality/issue-list";
import { PreviewTable } from "@/components/quality/preview-table";
import { SummaryCards } from "@/components/quality/summary-cards";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listDashboardsOfDataset } from "@/lib/db/dashboards";
import { listRecipes } from "@/lib/db/recipes";
import { UserError } from "@/lib/errors";
import { getDatasetReport } from "@/lib/services/datasets";

/** Dataset page: quality report and preparation of one imported file. */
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
  const recipes = (await listRecipes()).map((recipe) => ({
    id: recipe.id,
    name: recipe.name,
    stepCount: (recipe.steps as unknown[]).length,
  }));
  const dashboards = await listDashboardsOfDataset(dataset.id);
  const exportUrl = `/api/datasets/${dataset.id}/export?format=`;

  return (
    <>
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{dataset.name}</h1>
          <p className="text-sm text-muted-foreground">{dataset.fileName}</p>
        </div>
        {/* Plain download links: the browser handles the file, no JavaScript needed. */}
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/datasets/${dataset.id}/pipeline`} className={buttonVariants({ size: "sm" })}>
            <Workflow />
            Pipeline view
          </Link>
          <span className="text-sm text-muted-foreground">Download prepared data</span>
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

      <section className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-3">
        <LayoutDashboard className="size-5 text-primary" />
        <h2 className="mr-2 font-semibold">Dashboards</h2>
        {dashboards.length === 0 && <p className="text-sm text-muted-foreground">Turn this data into charts and indicators.</p>}
        {dashboards.map((dashboard) => (
          <Link key={dashboard.id} href={`/dashboards/${dashboard.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {dashboard.name}
          </Link>
        ))}
        <div className="ml-auto">
          <NewDashboardButton datasetId={dataset.id} />
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-3">
        <BrainCircuit className="size-5 text-primary" />
        <h2 className="mr-2 font-semibold">Predictions</h2>
        <p className="text-sm text-muted-foreground">Estimate a column from the others, or forecast a trend.</p>
        <Link href={`/datasets/${dataset.id}/predict`} className={`ml-auto ${buttonVariants({ size: "sm" })}`}>
          Open predictions
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Things to look at</h2>
        <IssueList datasetId={dataset.id} issues={report.issues} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Preparation steps</h2>
        <StepList datasetId={dataset.id} datasetName={dataset.name} steps={report.stepLog} recipes={recipes} />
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
