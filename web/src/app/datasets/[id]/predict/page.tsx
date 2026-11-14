import { ArrowLeft, BrainCircuit, TrendingUp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteButton } from "@/components/delete-button";
import { ForecastPanel } from "@/components/ml/forecast-panel";
import { TrainForm } from "@/components/ml/train-form";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { findDataset } from "@/lib/db/datasets";
import { listModelsOfDataset } from "@/lib/db/models";
import type { Step } from "@/lib/engine/types";
import { UserError } from "@/lib/errors";
import type { ModelReport } from "@/lib/ml/types";
import { endOf } from "@/lib/pipeline/steps";
import { columnsAt } from "@/lib/services/datasets";

/**
 * Predictions page of a dataset: train a model, reopen saved models, forecast a measure.
 * It works on the data as it comes out of one step (?step=, by default the end of the pipeline).
 */
export default function PredictPage({ params, searchParams }: PageProps<"/datasets/[id]/predict">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Predict params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** One line summarising how good a saved model is. */
function scoreLine(report: ModelReport): string {
  if (report.task === "regression") return `error ${Math.round(report.metrics.improvement * 100)}% smaller than guessing`;
  return `right ${Math.round(report.metrics.accuracy * 100)}% of the time`;
}

async function Predict({ params, searchParams }: Pick<PageProps<"/datasets/[id]/predict">, "params" | "searchParams">) {
  const { id } = await params;
  const { step } = await searchParams;
  const dataset = await findDataset(id);
  if (!dataset) notFound();
  const stepId = typeof step === "string" ? step : endOf(dataset.steps as Step[]);
  let columns;
  try {
    columns = await columnsAt(dataset, stepId);
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    return (
      <StateMessage icon={TriangleAlert} title="We could not read this data" tone="error">
        {error.message}
      </StateMessage>
    );
  }
  const models = await listModelsOfDataset(id);

  return (
    <div className="space-y-6">
      <Link href={`/datasets/${id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        {dataset.name}
      </Link>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Predictions</h1>
        <p className="text-sm text-muted-foreground">Let the app learn from your data to estimate a value, or to continue a trend into the future.</p>
      </header>

      <section className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <BrainCircuit className="size-5 text-primary" />
          Predict a column from the others
        </h2>
        <TrainForm datasetId={id} stepId={stepId} columns={columns} />
        {models.length > 0 && (
          <div className="border-t pt-4">
            <h3 className="mb-2 text-sm font-medium">Models you trained</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {models.map((model) => (
                <li key={model.id} className="relative flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <Link href={`/models/${model.id}`} className="block truncate font-medium after:absolute after:inset-0">
                      {model.name}
                    </Link>
                    <p className="truncate text-muted-foreground">{scoreLine(model.report as ModelReport)}</p>
                  </div>
                  <div className="relative z-1">
                    <DeleteButton url={`/api/models/${model.id}`} name={model.name} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <TrendingUp className="size-5 text-primary" />
          Forecast the future
        </h2>
        <ForecastPanel datasetId={id} stepId={stepId} columns={columns} />
      </section>
    </div>
  );
}
