import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { StateMessage } from "@/components/state-message";
import { Skeleton } from "@/components/ui/skeleton";
import { withLayouts } from "@/lib/dashboard/layout";
import type { Filter, Widget } from "@/lib/dashboard/types";
import { findDashboard } from "@/lib/db/dashboards";
import { UserError } from "@/lib/errors";
import { computeDashboard } from "@/lib/services/dashboards";
import { columnsAt } from "@/lib/services/datasets";

/** Dashboard page: the charts and indicators built on one dataset. */
export default function DashboardPage({ params }: PageProps<"/dashboards/[id]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard params={params} />
    </Suspense>
  );
}

async function Dashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dashboard = await findDashboard(id);
  if (!dashboard) notFound();
  const widgets = withLayouts(dashboard.widgets as Widget[]);
  const filters = dashboard.filters as Filter[]; // the filters left on last time

  let data, columns;
  try {
    // The columns offered in the chart builder are those of the step this dashboard reads.
    [data, columns] = await Promise.all([computeDashboard(id, widgets, filters), columnsAt(dashboard.dataset, dashboard.stepId)]);
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    return (
      <StateMessage icon={TriangleAlert} title="We could not load this dashboard" tone="error">
        {error.message}
      </StateMessage>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href={`/datasets/${dashboard.datasetId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {dashboard.dataset.name}
      </Link>
      <DashboardView
        // A new key when the widgets were replaced on the server (suggestions), so the view starts from them.
        key={dashboard.updatedAt.toISOString()}
        id={id}
        initialName={dashboard.name}
        initialWidgets={widgets}
        initialData={data}
        initialFilters={filters}
        columns={columns}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-72" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
