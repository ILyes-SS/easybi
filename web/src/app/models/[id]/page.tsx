import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModelReportView } from "@/components/ml/model-report";
import { WhatIf } from "@/components/ml/what-if";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { findModel } from "@/lib/db/models";
import type { ModelReport } from "@/lib/ml/types";

/** Model page: how good a trained model is, why, and a simulator to try it. */
export default function ModelPage({ params }: PageProps<"/models/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Model params={params} />
    </Suspense>
  );
}

async function Model({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const model = await findModel(id);
  if (!model) notFound();
  const report = model.report as ModelReport;

  return (
    <div className="space-y-6">
      <Link href={`/datasets/${model.datasetId}/predict`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Predictions on {model.dataset.name}
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{model.name}</h1>
        <Badge variant="secondary">{report.task === "regression" ? "Predicts a number" : "Predicts a category"}</Badge>
        <p className="w-full text-sm text-muted-foreground">
          Learned on {report.trainRows} rows, checked on {report.testRows} rows it had never seen.
        </p>
      </header>
      <ModelReportView report={report} />
      <section className="rounded-xl border bg-card p-4">
        <h2 className="font-semibold">What if?</h2>
        <p className="mb-4 text-sm text-muted-foreground">Change the values and see what the model predicts. It starts on a typical case.</p>
        <WhatIf modelId={model.id} target={model.target} features={report.features} />
      </section>
    </div>
  );
}
