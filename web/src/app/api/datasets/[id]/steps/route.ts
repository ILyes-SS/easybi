import { errorResponse, UserError } from "@/lib/errors";
import { addStep, undoLastStep } from "@/lib/services/preparation";

/** POST /api/datasets/:id/steps — add a preparation step. Body: { type, params }. */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/steps">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    // Only the shape is checked here; the engine checks that the step itself makes sense.
    if (typeof body?.type !== "string" || typeof body.params !== "object" || body.params === null) {
      throw new UserError("This step is not valid.");
    }
    await addStep(id, body.type, body.params);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** DELETE /api/datasets/:id/steps — undo the most recent step. */
export async function DELETE(_request: Request, context: RouteContext<"/api/datasets/[id]/steps">) {
  try {
    const { id } = await context.params;
    await undoLastStep(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
