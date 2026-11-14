import { errorResponse, UserError } from "@/lib/errors";
import { replayDashboard } from "@/lib/services/dashboards";

/** POST /api/dashboards/:id/replay — rebuild the dashboard on a new file (form field "file"); returns the new dashboard's id. */
export async function POST(request: Request, context: RouteContext<"/api/dashboards/[id]/replay">) {
  try {
    const { id } = await context.params;
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new UserError("No file was received.");
    const dashboard = await replayDashboard(id, file);
    return Response.json({ id: dashboard.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
