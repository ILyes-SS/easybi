import { errorResponse, UserError } from "@/lib/errors";
import { saveLayout } from "@/lib/services/preparation";

/** PUT /api/datasets/:id/layout — remember where nodes were dragged. Body: { nodeId: { x, y }, ... }. */
export async function PUT(request: Request, context: RouteContext<"/api/datasets/[id]/layout">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body !== "object" || body === null) throw new UserError("These positions are not valid.");
    await saveLayout(id, body);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
