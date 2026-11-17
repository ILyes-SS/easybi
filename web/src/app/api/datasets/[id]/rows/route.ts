import { rowsOfBar } from "@/lib/engine/client";
import { errorResponse, UserError } from "@/lib/errors";
import { engineInput, requireDataset } from "@/lib/services/datasets";

/**
 * GET /api/datasets/:id/rows?step=&column=&label= — the rows behind one bar of a column's
 * chart in the quality report, or with &outliers=1 behind its outliers. Returns a table preview.
 */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/rows">) {
  try {
    const { id } = await context.params;
    const query = new URL(request.url).searchParams;
    const column = query.get("column");
    const label = query.get("label");
    if (!column || (label === null && !query.has("outliers"))) throw new UserError("Choose a bar of a chart.");
    const input = await engineInput(await requireDataset(id), query.get("step") ?? undefined);
    return Response.json(await rowsOfBar(input, column, label === null ? { outliers: true } : { label }));
  } catch (error) {
    return errorResponse(error);
  }
}
