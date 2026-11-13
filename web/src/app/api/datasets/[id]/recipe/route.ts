import { errorResponse, UserError } from "@/lib/errors";
import { applyRecipe } from "@/lib/services/preparation";

/** POST /api/datasets/:id/recipe — replace the dataset's steps with a saved recipe. Body: { recipeId }. */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/recipe">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.recipeId !== "string") throw new UserError("No recipe was chosen.");
    await applyRecipe(id, body.recipeId);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
