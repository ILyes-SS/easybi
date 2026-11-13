import { errorResponse } from "@/lib/errors";
import { removeDataset } from "@/lib/services/datasets";

/** DELETE /api/datasets/:id — delete a dataset and its file. */
export async function DELETE(_request: Request, context: RouteContext<"/api/datasets/[id]">) {
  try {
    const { id } = await context.params;
    await removeDataset(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
