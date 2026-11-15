import { ArrowLeft, FileSearch, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DataMenu } from "@/components/pipeline/data-menu";
import { PipelineCanvas } from "@/components/pipeline/pipeline-canvas";
import { ApplyRecipeMenu, SaveRecipeButton } from "@/components/prepare/recipe-actions";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listDashboardsOfDataset } from "@/lib/db/dashboards";
import { findDataset, listDatasets } from "@/lib/db/datasets";
import { listModelsOfDataset } from "@/lib/db/models";
import { listRecipes } from "@/lib/db/recipes";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { buildGraph } from "@/lib/pipeline/build-graph";
import type { Layout } from "@/lib/pipeline/steps";
import { runDataset } from "@/lib/services/datasets";

/**
 * Dataset page, the main screen of the app: the dataset's pipeline as a
 * canvas of connected nodes, from the file to the dashboards and models.
 */
export default function DatasetPage({ params }: PageProps<"/datasets/[id]">) {
  return (
    // The canvas fills the window under the site header (3.5rem tall plus its 1px border).
    <div className="fixed inset-x-0 top-[calc(3.5rem+1px)] bottom-0 flex flex-col bg-muted/30">
      <Suspense fallback={<Skeleton className="m-4 flex-1 rounded-xl" />}>
        <Pipeline params={params} />
      </Suspense>
    </div>
  );
}

async function Pipeline({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dataset = await findDataset(id);
  if (!dataset) notFound();
  const steps = dataset.steps as Step[];

  let run;
  try {
    // The whole pipeline is run on every load: the colours and row counts on the canvas are always current.
    // Each node also gets its first rows, so its panel opens at once.
    run = await runDataset(dataset, steps, true);
  } catch (error) {
    // UserError messages are written for the user (e.g. "engine is not running"); show them as they are.
    if (!(error instanceof UserError)) throw error;
    return (
      <div className="m-4">
        <StateMessage icon={TriangleAlert} title="We could not run this pipeline" tone="error">
          {error.message}
        </StateMessage>
      </div>
    );
  }
  const [dashboards, models, recipes, all] = await Promise.all([listDashboardsOfDataset(id), listModelsOfDataset(id), listRecipes(), listDatasets()]);
  const datasets = all.map(({ id, name }) => ({ id, name }));
  const graph = buildGraph({ fileName: dataset.fileName, steps, run, layout: dataset.layout as Layout, dashboards, models, datasetId: id, datasets });

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background px-4 py-2">
        <Link href="/" aria-label="All datasets" title="All datasets" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="truncate font-semibold">{dataset.name}</h1>
        <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground lg:block">
          Click a node to see its data and settings. Hover it and click its + to add a step, a dashboard or a model. Drag from a right dot to a left dot to link two nodes.
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          {/* The other view of the same data: its quality report as one page. */}
          <Link href={`/datasets/${id}/report`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            <FileSearch />
            Quality report
          </Link>
          <DataMenu datasetId={id} watchFile={dataset.watchFile} />
          {recipes.length > 0 && (
            <ApplyRecipeMenu
              datasetId={id}
              recipes={recipes.map((recipe) => ({ id: recipe.id, name: recipe.name, stepCount: (recipe.steps as unknown[]).length }))}
              hasSteps={steps.length > 0}
            />
          )}
          {steps.length > 0 && <SaveRecipeButton datasetId={id} defaultName={`${dataset.name} cleaning`} />}
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <PipelineCanvas datasetId={id} datasets={datasets} nodes={graph.nodes} edges={graph.edges} />
      </div>
    </>
  );
}
