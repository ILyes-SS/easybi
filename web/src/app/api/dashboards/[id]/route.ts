import { errorResponse, UserError } from "@/lib/errors";
import { isReportPeriod } from "@/lib/services/automation";
import { removeDashboard, saveDashboard } from "@/lib/services/dashboards";

/** PATCH /api/dashboards/:id — rename, replace the widgets and/or remember the filters. Body: { name?, widgets?, filters?, reportEvery? } (reportEvery: "day", "week", "month" or null). */
export async function PATCH(request: Request, context: RouteContext<"/api/dashboards/[id]">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const validName = body?.name === undefined || typeof body.name === "string";
    const validWidgets = body?.widgets === undefined || Array.isArray(body.widgets);
    const validFilters = body?.filters === undefined || Array.isArray(body.filters);
    const validSchedule = body?.reportEvery === undefined || body.reportEvery === null || isReportPeriod(body.reportEvery);
    if (!body || !validName || !validWidgets || !validFilters || !validSchedule) throw new UserError("These changes are not valid.");
    await saveDashboard(id, { name: body.name, widgets: body.widgets, filters: body.filters, reportEvery: body.reportEvery });
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** DELETE /api/dashboards/:id — delete a dashboard. */
export async function DELETE(_request: Request, context: RouteContext<"/api/dashboards/[id]">) {
  try {
    const { id } = await context.params;
    await removeDashboard(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
