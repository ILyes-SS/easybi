import { errorResponse } from "@/lib/errors";
import { suggestDashboard } from "@/lib/services/dashboards";

/** POST /api/dashboards/:id/suggest — replace the widgets with the engine's suggestions. */
export async function POST(_request: Request, context: RouteContext<"/api/dashboards/[id]/suggest">) {
  try {
    const { id } = await context.params;
    await suggestDashboard(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
