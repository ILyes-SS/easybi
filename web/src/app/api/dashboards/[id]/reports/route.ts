import { listReports } from "@/lib/db/automation";
import { errorResponse } from "@/lib/errors";
import { saveReport } from "@/lib/services/automation";
import { requireDashboard } from "@/lib/services/dashboards";

/** GET /api/dashboards/:id/reports — the saved reports of a dashboard and its schedule. */
export async function GET(_request: Request, context: RouteContext<"/api/dashboards/[id]/reports">) {
  try {
    const { id } = await context.params;
    const dashboard = await requireDashboard(id);
    return Response.json({ reportEvery: dashboard.reportEvery, reports: await listReports(id) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** POST /api/dashboards/:id/reports — save a report of the dashboard now. */
export async function POST(_request: Request, context: RouteContext<"/api/dashboards/[id]/reports">) {
  try {
    const { id } = await context.params;
    const report = await saveReport(id);
    return Response.json({ id: report.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
