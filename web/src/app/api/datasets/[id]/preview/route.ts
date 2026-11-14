import { errorResponse } from "@/lib/errors";
import { SOURCE } from "@/lib/pipeline/steps";
import { previewNode } from "@/lib/services/datasets";

/**
 * GET /api/datasets/:id/preview?step= — what goes in and out of one node
 * (default: the file): { input, output, issues, result }.
 */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/preview">) {
  try {
    const { id } = await context.params;
    return Response.json(await previewNode(id, new URL(request.url).searchParams.get("step") ?? SOURCE));
  } catch (error) {
    return errorResponse(error);
  }
}
