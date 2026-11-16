import { Suspense } from "react";
import { DashboardList } from "@/components/dashboard/dashboard-list";
import { TemplateCards } from "@/components/dashboard/template-cards";
import { DatasetList, DatasetListSkeleton } from "@/components/datasets/dataset-list";
import { NewWorkflow } from "@/components/datasets/new-workflow";
import { TEMPLATES } from "@/lib/templates";
import { UploadDropzone } from "@/components/upload/upload-dropzone";

/** Home page: import a file, and open the datasets and dashboards already there. */
export default function HomePage() {
  return (
    <div className="space-y-10">
      <section className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Turn any data file into insight</h1>
          <p className="text-muted-foreground">
            Import a file to check its quality, clean it, build dashboards and make predictions. No code needed.
          </p>
        </div>
        <UploadDropzone />
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Or start an empty workflow and upload its files on its canvas, one file node each:</p>
          <NewWorkflow />
        </div>
      </section>
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Or start from an example</h2>
          <p className="text-sm text-muted-foreground">Sample data, already cleaned, with a ready-made dashboard you can edit.</p>
        </div>
        <TemplateCards templates={TEMPLATES.map(({ id, name, description }) => ({ id, name, description }))} />
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Your datasets</h2>
        <Suspense fallback={<DatasetListSkeleton />}>
          <DatasetList />
        </Suspense>
      </section>
      <Suspense>
        <DashboardList />
      </Suspense>
    </div>
  );
}
