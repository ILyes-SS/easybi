import { stepChanges } from "@/lib/engine/client";
import { errorResponse, UserError } from "@/lib/errors";
import { engineInput, requireDataset } from "@/lib/services/datasets";

/** GET /api/datasets/:id/changes?step= — the rows one step removed and edited: { removed, edited: { before, after } }. */
export async function GET(request: Request, context: RouteContext<"/api/datasets/[id]/changes">) {
  try {
    const { id } = await context.params;
    const step = new URL(request.url).searchParams.get("step");
    if (!step) throw new UserError("Choose a step.");
    // The chain of steps leading to this one, this one last: what the engine compares.
    return Response.json(await stepChanges(await engineInput(await requireDataset(id), step)));
  } catch (error) {
    return errorResponse(error);
  }
}
