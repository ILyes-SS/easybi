import { errorResponse } from "@/lib/errors";
import { duplicateDashboard } from "@/lib/services/dashboards";

/** POST /api/dashboards/:id/duplicate — copy a dashboard; returns the id of the copy. */
export async function POST(_request: Request, context: RouteContext<"/api/dashboards/[id]/duplicate">) {
  try {
    const { id } = await context.params;
    const copy = await duplicateDashboard(id);
    return Response.json({ id: copy.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
