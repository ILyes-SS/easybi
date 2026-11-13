import { Suspense } from "react";
import { DashboardList } from "@/components/dashboard/dashboard-list";
import { DatasetList, DatasetListSkeleton } from "@/components/datasets/dataset-list";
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
