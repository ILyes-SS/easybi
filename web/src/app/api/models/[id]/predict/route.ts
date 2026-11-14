import { errorResponse, UserError } from "@/lib/errors";
import { predictCase } from "@/lib/services/ml";

/** POST /api/models/:id/predict — what-if prediction. Body: { inputs: { column: value } }. */
export async function POST(request: Request, context: RouteContext<"/api/models/[id]/predict">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.inputs !== "object" || body.inputs === null) throw new UserError("No values were sent.");
    return Response.json(await predictCase(id, body.inputs));
  } catch (error) {
    return errorResponse(error);
  }
}
