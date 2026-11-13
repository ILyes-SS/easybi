import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { listDashboards } from "@/lib/db/dashboards";

/** Grid of saved dashboards (loaded on the server). Renders nothing while there are none. */
export async function DashboardList() {
  const dashboards = await listDashboards();
  if (dashboards.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Your dashboards</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {dashboards.map((dashboard) => {
          const count = (dashboard.widgets as unknown[]).length;
          return (
            <li key={dashboard.id} className="relative flex items-start gap-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <LayoutDashboard className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/dashboards/${dashboard.id}`} className="block truncate font-medium after:absolute after:inset-0">
                  {dashboard.name}
                </Link>
                <p className="truncate text-sm text-muted-foreground">
                  {count} {count === 1 ? "item" : "items"} · on {dashboard.dataset.name}
                </p>
              </div>
              <div className="relative z-1">
                <DeleteButton url={`/api/dashboards/${dashboard.id}`} name={dashboard.name} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
