import { errorResponse, UserError } from "@/lib/errors";
import { saveRecipe } from "@/lib/services/preparation";

/** POST /api/recipes — save a dataset's steps as a recipe. Body: { datasetId, name }. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.datasetId !== "string" || typeof body.name !== "string") {
      throw new UserError("A dataset and a name are required.");
    }
    const recipe = await saveRecipe(body.datasetId, body.name);
    return Response.json({ id: recipe.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
