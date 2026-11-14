import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PipelineCanvas } from "@/components/pipeline/pipeline-canvas";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { listDashboardsOfDataset } from "@/lib/db/dashboards";
import { listModelsOfDataset } from "@/lib/db/models";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { buildGraph } from "@/lib/pipeline/build-graph";
import { getDatasetReport } from "@/lib/services/datasets";

/** Pipeline page: a dataset's journey from file to dashboards and models, as a canvas of connected nodes. */
export default function PipelinePage({ params }: PageProps<"/datasets/[id]/pipeline">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh] rounded-xl" />}>
      <Pipeline params={params} />
    </Suspense>
  );
}

async function Pipeline({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let result;
  try {
    result = await getDatasetReport(id);
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    return (
      <StateMessage icon={TriangleAlert} title="We could not load this pipeline" tone="error">
        {error.message}
      </StateMessage>
    );
  }
  if (!result) notFound();
  const { dataset, report } = result;
  const [dashboards, models] = await Promise.all([listDashboardsOfDataset(id), listModelsOfDataset(id)]);

  const graph = buildGraph({
    datasetId: id,
    fileName: dataset.fileName,
    sourceRows: report.stepLog[0]?.rowsBefore ?? report.rows,
    steps: dataset.steps as Step[],
    stepLog: report.stepLog,
    issues: report.issues,
    dashboards,
    models: models.map(({ id, name }) => ({ id, name })),
  });

  return (
    <div className="space-y-4">
      <Link href={`/datasets/${id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        {dataset.name}
      </Link>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
        <p className="text-sm text-muted-foreground">
          From your file to your results, step by step. Add a step at the end, remove any step with its × button, or open what was built on
          the data.
        </p>
      </header>
      <PipelineCanvas datasetId={id} nodes={graph.nodes} edges={graph.edges} />
    </div>
  );
}
