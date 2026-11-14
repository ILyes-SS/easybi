import { errorResponse, UserError } from "@/lib/errors";
import { newDashboard } from "@/lib/services/dashboards";

/** POST /api/dashboards — create an empty dashboard. Body: { datasetId, stepId? }. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.datasetId !== "string") throw new UserError("A dataset is required.");
    const dashboard = await newDashboard(body.datasetId, typeof body.stepId === "string" ? body.stepId : undefined);
    return Response.json({ id: dashboard.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
