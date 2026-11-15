import { errorResponse, UserError } from "@/lib/errors";
import { trainAndSaveModel } from "@/lib/services/ml";

/** POST /api/models — train a model. Body: { datasetId, target, features?, stepId?, algorithm? }. Returns its id. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.datasetId !== "string" || typeof body.target !== "string") {
      throw new UserError("Choose the column to predict.");
    }
    const features = Array.isArray(body.features) ? body.features.filter((name: unknown) => typeof name === "string") : null;
    const model = await trainAndSaveModel(body.datasetId, body.target, features, typeof body.stepId === "string" ? body.stepId : undefined, typeof body.algorithm === "string" ? body.algorithm : undefined);
    return Response.json({ id: model.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
