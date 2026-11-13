import { errorResponse, UserError } from "@/lib/errors";
import { removeDashboard, saveDashboard } from "@/lib/services/dashboards";

/** PATCH /api/dashboards/:id — rename and/or replace the widgets. Body: { name?, widgets? }. */
export async function PATCH(request: Request, context: RouteContext<"/api/dashboards/[id]">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const validName = body?.name === undefined || typeof body.name === "string";
    const validWidgets = body?.widgets === undefined || Array.isArray(body.widgets);
    if (!body || !validName || !validWidgets) throw new UserError("These changes are not valid.");
    await saveDashboard(id, { name: body.name, widgets: body.widgets });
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
