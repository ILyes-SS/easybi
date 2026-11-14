import { errorResponse, UserError } from "@/lib/errors";
import { forecastDataset } from "@/lib/services/ml";

/** POST /api/datasets/:id/forecast — forecast a measure. Body: { date, value, agg, horizon? }. */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/forecast">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.date !== "string" || typeof body.value !== "string") {
      throw new UserError("Choose a date column and the measure to forecast.");
    }
    const horizon = Number.isInteger(body.horizon) && body.horizon > 0 ? body.horizon : undefined;
    return Response.json(await forecastDataset(id, { date: body.date, value: body.value, agg: ["sum", "mean"].includes(body.agg) ? body.agg : "auto", horizon }));
  } catch (error) {
    return errorResponse(error);
  }
}
