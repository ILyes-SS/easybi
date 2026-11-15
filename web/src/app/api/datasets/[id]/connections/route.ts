import { errorResponse, UserError } from "@/lib/errors";
import { connect } from "@/lib/services/preparation";

/**
 * POST /api/datasets/:id/connections — draw a link: the node `to` now reads from the node `from`.
 * Body: { from, to, port? }. `from` = "none" deletes the link; `port` = "other" is a merge step's second input.
 */
export async function POST(request: Request, context: RouteContext<"/api/datasets/[id]/connections">) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.from !== "string" || typeof body.to !== "string") throw new UserError("This link is not valid.");
    await connect(id, body.from, body.to, body.port === "other" ? "other" : undefined);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
