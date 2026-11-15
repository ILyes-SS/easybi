import { errorResponse, UserError } from "@/lib/errors";
import { getDatasetReport } from "@/lib/services/datasets";

/** GET /api/datasets/:id/report?step= — the quality report of the data at one step (default: the end of the pipeline). */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/report">) {
  try {
    const { id } = await context.params;
    const result = await getDatasetReport(id, new URL(request.url).searchParams.get("step") ?? undefined);
    if (!result) throw new UserError("This dataset no longer exists.");
    return Response.json(result.report);
  } catch (error) {
    return errorResponse(error);
  }
}
