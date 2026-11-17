import { TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DataMenu } from "@/components/pipeline/data-menu";
import { EmptyWorkflow } from "@/components/pipeline/empty-workflow";
import { PipelineCanvas } from "@/components/pipeline/pipeline-canvas";
import { ApplyRecipeMenu, SaveRecipeButton } from "@/components/prepare/recipe-actions";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/components/view-switch";
import { listDashboardsOfDataset } from "@/lib/db/dashboards";
import { findDataset, listDatasets } from "@/lib/db/datasets";
import { listModelsOfDataset } from "@/lib/db/models";
import { listRecipes } from "@/lib/db/recipes";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import { buildGraph } from "@/lib/pipeline/build-graph";
import type { Layout } from "@/lib/pipeline/steps";
import { hasFile, runDataset } from "@/lib/services/datasets";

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

  // A new workflow without its first file: one node to upload it into, nothing to run yet.
  if (!hasFile(dataset)) {
    return (
      <>
        <header className="flex items-center gap-4 border-b bg-background px-4 py-2">
          <h1 className="truncate font-semibold">{dataset.name}</h1>
          <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground lg:block">Upload the workflow&apos;s first file: its steps, merges, dashboards and models then grow from it.</p>
        </header>
        <div className="min-h-0 flex-1">
          <EmptyWorkflow datasetId={id} />
          <ViewSwitch datasetId={id} to="standard" />
        </div>
      </>
    );
  }

  // Asked for while the engine runs: the database is far away, waiting for both one after the other doubles the wait.
  const lists = Promise.all([listDashboardsOfDataset(id), listModelsOfDataset(id), listRecipes(), listDatasets()]);
  lists.catch(() => {}); // when the run fails below, nobody awaits it: its failure must not crash the server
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
  const [dashboards, models, recipes, all] = await lists;
  // Workflows without a file have no data to merge with.
  const datasets = all.filter(hasFile).map(({ id, name }) => ({ id, name }));
  const graph = buildGraph({ fileName: dataset.fileName, steps, run, layout: dataset.layout as Layout, dashboards, models, datasetId: id, datasets });

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background px-4 py-2">
        <h1 className="truncate font-semibold">{dataset.name}</h1>
        <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground lg:block">
          Click a node to see its data and settings. Hover it and click its + to add a step, a dashboard or a model. Drag from a right dot to a left dot to link two nodes.
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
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
        <ViewSwitch datasetId={id} to="standard" />
      </div>
    </>
  );
}
