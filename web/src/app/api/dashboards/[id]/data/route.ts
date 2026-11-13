import { errorResponse, UserError } from "@/lib/errors";
import { computeDashboard } from "@/lib/services/dashboards";

/**
 * POST /api/dashboards/:id/data — compute widgets. Body: { widgets, filters? }.
 * POST although it changes nothing: the widget descriptions are too large for a URL.
 */
export async function POST(request: Request, context: RouteContext<"/api/dashboards/[id]/data">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (!Array.isArray(body?.widgets)) throw new UserError("No charts were sent.");
    return Response.json(await computeDashboard(id, body.widgets, Array.isArray(body.filters) ? body.filters : []));
  } catch (error) {
    return errorResponse(error);
  }
}
