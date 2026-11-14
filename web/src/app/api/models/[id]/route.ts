import { errorResponse } from "@/lib/errors";
import { removeModel } from "@/lib/services/ml";

/** DELETE /api/models/:id — delete a model and its file. */
export async function DELETE(_request: Request, context: RouteContext<"/api/models/[id]">) {
  try {
    const { id } = await context.params;
    await removeModel(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
