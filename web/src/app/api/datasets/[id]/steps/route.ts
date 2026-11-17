import { errorResponse, UserError } from "@/lib/errors";
import { addSteps, removeStep, saveLayout, undoLastStep, updateStep } from "@/lib/services/preparation";

const isObject = (value: unknown): value is Record<string, never> => typeof value === "object" && value !== null;
const optionalText = (value: unknown) => (typeof value === "string" ? value : undefined);

/**
 * POST /api/datasets/:id/steps — add a preparation step. Returns { id }.
 * Body: { type, params, after?, before?, strict?, position?, moved? }.
 * `after`/`before`/`strict`: see `addStep`. `position` is where the canvas
 * puts the new node and `moved` the nodes it pushed aside to make room.
 * Several steps in a row: { chain: [{ type, params }], positions?: [...], ... } instead
 * of type, params and position (see `addSteps`). Returns { id: the last one, ids }.
 * `ids`: the ids the canvas chose for the new steps (see `addSteps`).
 */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/steps">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const chain: unknown[] = Array.isArray(body?.chain) ? body.chain : [body];
    const positions: unknown[] = Array.isArray(body?.positions) ? body.positions : [body?.position];
    // Only the shape is checked here; the engine checks that the step itself makes sense.
    if (!chain.every((step) => isObject(step) && typeof step.type === "string" && isObject(step.params))) throw new UserError("This step is not valid.");
    const added = await addSteps(id, chain as { type: string; params: Record<string, never> }[], {
      after: optionalText(body.after), before: optionalText(body.before), strict: body.strict === true,
      ids: Array.isArray(body.ids) ? body.ids.map((stepId: unknown) => (typeof stepId === "string" ? stepId : undefined)) : undefined,
    });
    const placed = Object.fromEntries(added.flatMap((step, index) => (isObject(positions[index]) ? [[step.id, positions[index]]] : [])));
    if (Object.keys(placed).length) await saveLayout(id, { ...(isObject(body.moved) ? body.moved : {}), ...placed });
    return Response.json({ id: added.at(-1)!.id, ids: added.map((step) => step.id) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** PATCH /api/datasets/:id/steps — change a step's settings. Body: { stepId, params }. */
export async function PATCH(request: Request, context: RouteContext<"/api/datasets/[id]/steps">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.stepId !== "string" || !isObject(body.params)) throw new UserError("This step is not valid.");
    await updateStep(id, body.stepId, body.params);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** DELETE /api/datasets/:id/steps — remove one step with ?stepId=, or the last one of the pipeline without it. */
export async function DELETE(request: Request, context: RouteContext<"/api/datasets/[id]/steps">) {
  try {
    const { id } = await context.params;
    const stepId = new URL(request.url).searchParams.get("stepId");
    if (stepId) await removeStep(id, stepId);
    else await undoLastStep(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
